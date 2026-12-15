import { Calendar, Card, Flex, message, Popover, Space, Spin, Tooltip, Typography } from "antd";
import type { Dayjs } from "dayjs";
import dayjs from "dayjs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import styled from "styled-components";
import type {
	CreateWorkRecordReq,
	WorkRecordContributionItem,
	WorkRecordDetail,
} from "@/api/services/workRecordService";
import workRecordService from "@/api/services/workRecordService";
import holidayService, { type HolidayCalendarItem } from "@/api/services/holidayService";
import { Icon } from "@/components/icon";
import { useMediaQuery } from "@/hooks/use-media-query";
import { themeVars } from "@/theme/theme.css";
import { Button } from "@/ui/button";
import { AiReportModal } from "./ai-report-modal";
import {
	type CalendarCellRecord,
	mapCalendarSummaryItem,
	mapThemeListToOptions,
	mapWorkRecordDetail,
	parseImportRecordsPayload,
	resolveThemeIdByThemeValue,
} from "./api-adapter";
import { ContributionGraph } from "./contribution-graph";
import { ExportModal } from "./export-modal";
import { type ExportFormat, exportRecords } from "./export-records";
import { type CreateRecordFormPayload, RecordFormModal } from "./record-form-modal";
import { RecordList } from "./record-list";
import { TodoPanel } from "./todo-panel";
import {
	compareWorkRecords,
	getRecordTheme,
	getRecordThemeLabel,
	type RecordThemeOption,
	type WorkRecord,
} from "./types";

const dateKey = (date: Dayjs) => date.format("YYYY-MM-DD");
const SELECTED_DATE_STORAGE_KEY = "work-record.selectedDate";

const parseSelectedDate = (value: unknown): Dayjs | null => {
	if (typeof value !== "string") return null;
	const parsed = dayjs(value, "YYYY-MM-DD", true);
	return parsed.isValid() ? parsed : null;
};

const resolveSelectedDateFromLocationState = (state: unknown): Dayjs | null => {
	if (!state || typeof state !== "object") return null;
	return parseSelectedDate((state as { selectedDate?: unknown }).selectedDate);
};

const resolveStoredSelectedDate = (): Dayjs | null => {
	if (typeof window === "undefined") return null;
	return parseSelectedDate(window.localStorage.getItem(SELECTED_DATE_STORAGE_KEY));
};

const replaceCurrentRouteSelectedDate = (selectedDate: string) => {
	if (typeof window === "undefined") return;
	const currentState = window.history.state;
	const currentRouteState = currentState && typeof currentState === "object" ? currentState.usr : undefined;
	window.history.replaceState(
		{
			...(currentState && typeof currentState === "object" ? currentState : {}),
			usr: {
				...(currentRouteState && typeof currentRouteState === "object" ? currentRouteState : {}),
				selectedDate,
			},
		},
		"",
		window.location.href,
	);
};

const getCurrentWorkweekRange = (): [Dayjs, Dayjs] => {
	const today = dayjs();
	const monday = today.subtract((today.day() + 6) % 7, "day").startOf("day");
	return [monday, monday.add(4, "day")];
};

export default function RecordPage() {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const location = useLocation();
	const isMobile = useMediaQuery({ maxWidth: 767 });
	const calendarRequestIdRef = useRef(0);
	const calendarCardRef = useRef<HTMLDivElement>(null);
	const createOpenRef = useRef(false);
	const hoverRecordsByDateRef = useRef<Record<string, WorkRecord[]>>({});
	const dayRequestsRef = useRef(new Map<string, Promise<WorkRecord[]>>());
	const [selectedDate, setSelectedDate] = useState(
		() => resolveSelectedDateFromLocationState(location.state) ?? resolveStoredSelectedDate() ?? dayjs(),
	);
	const [calendarRecords, setCalendarRecords] = useState<CalendarCellRecord[]>([]);
	const [dayRecords, setDayRecords] = useState<WorkRecord[]>([]);
	const [hoverRecordsByDate, setHoverRecordsByDate] = useState<Record<string, WorkRecord[]>>({});
	const [themes, setThemes] = useState<RecordThemeOption[]>([]);
	const [calendarLoading, setCalendarLoading] = useState(false);
	const [holidayItems, setHolidayItems] = useState<HolidayCalendarItem[]>([]);
	const [dayLoading, setDayLoading] = useState(false);
	const [highlight, setHighlight] = useState<{ id: string; mode: "flight" | "flash" }>();
	const highlightTimerRef = useRef<number | undefined>(undefined);
	const [exportCount, setExportCount] = useState(0);
	const [contributions, setContributions] = useState<WorkRecordContributionItem[]>([]);
	const [contributionsLoading, setContributionsLoading] = useState(false);
	const [contributionYear, setContributionYear] = useState(dayjs().year());
	const contributionYears = useMemo(() => Array.from({ length: 5 }, (_, index) => dayjs().year() - index), []);

	const [createOpen, setCreateOpen] = useState(false);
	const [exportOpen, setExportOpen] = useState(false);
	const [exportLoading, setExportLoading] = useState(false);
	const [includeNextWeekPlan, setIncludeNextWeekPlan] = useState(false);
	const [aiReportOpen, setAiReportOpen] = useState(false);
	const [aiWeeklyReport, setAiWeeklyReport] = useState("");
	const [aiNextWeekPlan, setAiNextWeekPlan] = useState("");
	const [aiNextWeekPlanLoading, setAiNextWeekPlanLoading] = useState(false);
	const [openPopoverDate, setOpenPopoverDate] = useState<string | null>(null);
	const [dotCapacity, setDotCapacity] = useState({ full: 3, withEllipsis: 2 });
	const [exportRange, setExportRange] = useState<[Dayjs, Dayjs]>(getCurrentWorkweekRange);
	const [exportFormat, setExportFormat] = useState<ExportFormat>("txt");

	const selectedDateKey = dateKey(selectedDate);
	const todayKey = dayjs().format("YYYY-MM-DD");
	const monthStart = selectedDate.startOf("month").format("YYYY-MM-DD");
	const monthEnd = selectedDate.endOf("month").format("YYYY-MM-DD");

	const summaryByDate = useMemo(() => {
		const result = new Map<string, CalendarCellRecord[]>();
		for (const record of calendarRecords) {
			if (!record.date) continue;
			const current = result.get(record.date);
			if (current) {
				current.push(record);
			} else {
				result.set(record.date, [record]);
			}
		}
		return result;
	}, [calendarRecords]);

	const holidayByDate = useMemo(() => new Map(holidayItems.map((item) => [item.date, item])), [holidayItems]);

	const loadRecordsForDate = useCallback((date: string) => {
		const existing = dayRequestsRef.current.get(date);
		if (existing) return existing;

		const request = workRecordService
			.getRecordsByDate(date)
			.then((records) => {
				const normalized = records.map(mapWorkRecordDetail).sort(compareWorkRecords);
				hoverRecordsByDateRef.current[date] = normalized;
				setHoverRecordsByDate((previous) => ({ ...previous, [date]: normalized }));
				return normalized;
			})
			.finally(() => dayRequestsRef.current.delete(date));
		dayRequestsRef.current.set(date, request);
		return request;
	}, []);

	const loadHoverRecords = useCallback(
		async (date: string) => {
			if (hoverRecordsByDateRef.current[date]) return;
			await loadRecordsForDate(date);
		},
		[loadRecordsForDate],
	);

	const loadThemeList = useCallback(async () => {
		const themeList = await workRecordService.getThemes();
		setThemes(mapThemeListToOptions(themeList));
	}, []);

	const loadCalendarSummary = useCallback(async (startDate: string, endDate: string) => {
		const requestId = ++calendarRequestIdRef.current;
		setCalendarLoading(true);
		try {
			const records = await workRecordService.getCalendarSummary({ startDate, endDate });
			if (requestId !== calendarRequestIdRef.current) return;
			const mappedSummary = records.map(mapCalendarSummaryItem).filter((item) => item.date);
			setCalendarRecords(mappedSummary);
		} finally {
			if (requestId === calendarRequestIdRef.current) {
				setCalendarLoading(false);
			}
		}
	}, []);

	const loadDayRecords = useCallback(
		async (date: string) => {
			setDayLoading(true);
			try {
				setDayRecords(await loadRecordsForDate(date));
			} finally {
				setDayLoading(false);
			}
		},
		[loadRecordsForDate],
	);

	const loadExportCount = useCallback(async (range: [Dayjs, Dayjs]) => {
		const startDate = range[0].format("YYYY-MM-DD");
		const endDate = range[1].format("YYYY-MM-DD");
		try {
			const records = await workRecordService.getCalendarSummary({ startDate, endDate });
			setExportCount(records.length);
		} catch {
			setExportCount(0);
		}
	}, []);

	const loadContributions = useCallback(async () => {
		setContributionsLoading(true);
		try {
			setContributions(await workRecordService.getContributions(contributionYear));
		} finally {
			setContributionsLoading(false);
		}
	}, [contributionYear]);

	useEffect(() => {
		void loadCalendarSummary(monthStart, monthEnd);
	}, [loadCalendarSummary, monthEnd, monthStart]);

	useEffect(() => {
		let cancelled = false;
		const rangeStart = dayjs(monthStart).subtract(7, "day").format("YYYY-MM-DD");
		const rangeEnd = dayjs(monthEnd).add(7, "day").format("YYYY-MM-DD");
		holidayService
			.getHolidayCalendar(rangeStart, rangeEnd)
			.then((items) => {
				if (!cancelled) setHolidayItems(items);
			})
			.catch(() => {
				if (!cancelled) setHolidayItems([]);
			});
		return () => {
			cancelled = true;
		};
	}, [monthEnd, monthStart]);

	useEffect(() => {
		void loadThemeList();
	}, [loadThemeList]);

	useEffect(() => {
		if (isMobile) return;
		void loadDayRecords(selectedDateKey);
	}, [isMobile, loadDayRecords, selectedDateKey]);

	useEffect(() => {
		void loadExportCount(exportRange);
	}, [exportRange, loadExportCount]);

	useEffect(() => {
		void loadContributions();
	}, [loadContributions]);

	useEffect(() => {
		const routeSelectedDate = resolveSelectedDateFromLocationState(location.state);
		if (!routeSelectedDate) return;

		const key = dateKey(routeSelectedDate);
		setSelectedDate((previous) => (previous.isSame(routeSelectedDate, "day") ? previous : routeSelectedDate));
		window.localStorage.setItem(SELECTED_DATE_STORAGE_KEY, key);
	}, [location.state]);

	useEffect(() => {
		if (!openPopoverDate) return;

		const closePopoverOnOutsidePointerDown = (event: PointerEvent) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			if (target.closest(".record-date-popover") || target.closest('[data-record-date-cell="true"]')) return;
			setOpenPopoverDate(null);
		};

		document.addEventListener("pointerdown", closePopoverOnOutsidePointerDown);
		return () => document.removeEventListener("pointerdown", closePopoverOnOutsidePointerDown);
	}, [openPopoverDate]);

	useEffect(() => {
		const calendarCard = calendarCardRef.current;
		if (!calendarCard) return;

		const updateDotCapacity = () => {
			const cell = calendarCard.querySelector<HTMLElement>(".ant-picker-cell-in-view [data-record-date-cell='true']");
			if (!cell) {
				const next = isMobile ? { full: 2, withEllipsis: 1 } : { full: 3, withEllipsis: 2 };
				setDotCapacity((previous) =>
					previous.full === next.full && previous.withEllipsis === next.withEllipsis ? previous : next,
				);
				return;
			}

			const records = cell.querySelector<HTMLElement>("[data-record-dots='true']");
			if (!records) return;
			const styles = getComputedStyle(records);
			const width = records.clientWidth;
			const gap = Number.parseFloat(styles.columnGap) || 0;
			const dotSize = Number.parseFloat(styles.getPropertyValue("--record-dot-size")) || 5;
			const ellipsisWidth = Number.parseFloat(styles.getPropertyValue("--record-ellipsis-width")) || 11;
			const full = Math.max(0, Math.floor((width + gap) / (dotSize + gap)));
			const withEllipsis = Math.max(0, Math.floor((width - ellipsisWidth) / (dotSize + gap)));
			setDotCapacity((previous) =>
				previous.full === full && previous.withEllipsis === withEllipsis ? previous : { full, withEllipsis },
			);
		};

		const frame = requestAnimationFrame(updateDotCapacity);
		const resizeObserver = new ResizeObserver(updateDotCapacity);
		resizeObserver.observe(calendarCard);
		window.addEventListener("resize", updateDotCapacity);
		return () => {
			cancelAnimationFrame(frame);
			resizeObserver.disconnect();
			window.removeEventListener("resize", updateDotCapacity);
		};
	}, [isMobile]);

	const reloadData = useCallback(async () => {
		await Promise.all([
			loadDayRecords(selectedDateKey),
			loadCalendarSummary(monthStart, monthEnd),
			loadThemeList(),
			loadExportCount(exportRange),
			loadContributions(),
		]);
	}, [
		exportRange,
		loadCalendarSummary,
		loadContributions,
		loadDayRecords,
		loadExportCount,
		loadThemeList,
		monthEnd,
		monthStart,
		selectedDateKey,
	]);

	const handleTodoCompleted = useCallback(
		(detail: WorkRecordDetail, flying: boolean) => {
			const record = mapWorkRecordDetail(detail);
			if (!record.date) return;
			const insertRecord = (records: WorkRecord[]) =>
				[...records.filter((item) => item.id !== record.id), record].sort(compareWorkRecords);

			if (record.date === selectedDateKey) setDayRecords(insertRecord);

			const cachedRecords = hoverRecordsByDateRef.current[record.date];
			if (cachedRecords) {
				const nextRecords = insertRecord(cachedRecords);
				hoverRecordsByDateRef.current[record.date] = nextRecords;
				setHoverRecordsByDate((previous) => ({ ...previous, [record.date]: nextRecords }));
			}

			const summary = mapCalendarSummaryItem({
				id: detail.id,
				recordDate: detail.recordDate,
				color: detail.theme?.color ?? "",
			});
			setCalendarRecords((previous) =>
				previous.some((item) => item.id === summary.id) ? previous : [...previous, summary],
			);

			if (dayjs(record.date).year() === contributionYear) {
				setContributions((previous) => {
					const existing = previous.find((item) => dayjs(item.date).format("YYYY-MM-DD") === record.date);
					const records = Number(existing?.records ?? 0) + 1;
					const level = (records >= 7 ? 4 : records >= 4 ? 3 : records >= 2 ? 2 : 1) as WorkRecordContributionItem["level"];
					const next = { date: record.date, records, level };
					return existing
						? previous.map((item) => (item === existing ? { ...item, records, level } : item))
						: [...previous, next];
				});
			}

			setHighlight({ id: record.id, mode: flying ? "flight" : "flash" });
			window.clearTimeout(highlightTimerRef.current);
			highlightTimerRef.current = window.setTimeout(() => setHighlight(undefined), 1600);
		},
		[contributionYear, selectedDateKey],
	);

	useEffect(() => () => window.clearTimeout(highlightTimerRef.current), []);

	const selectDate = useCallback((date: Dayjs) => {
		const key = dateKey(date);
		setSelectedDate((previous) => (previous.isSame(date, "day") ? previous : date));
		window.localStorage.setItem(SELECTED_DATE_STORAGE_KEY, key);
		replaceCurrentRouteSelectedDate(key);
	}, []);

	const openDatePopover = useCallback(
		(key: string) => {
			if (createOpenRef.current) return;
			selectDate(dayjs(key));
			setOpenPopoverDate(key);
			requestAnimationFrame(() => {
				void loadHoverRecords(key);
			});
		},
		[loadHoverRecords, selectDate],
	);

	const openCreateModalForDate = useCallback(
		(date: Dayjs) => {
			selectDate(date);
			createOpenRef.current = true;
			setOpenPopoverDate(null);
			setCreateOpen(true);
		},
		[selectDate],
	);

	const goDayDetail = useCallback(
		(date: string) => {
			setOpenPopoverDate(null);
			navigate(`/record/day/${date}`, { state: { selectedDate: selectedDateKey } });
		},
		[navigate, selectedDateKey],
	);

	const handleCreate = async (value: CreateRecordFormPayload) => {
		const selectedTheme = value.theme;
		const resolvedThemeId = resolveThemeIdByThemeValue(selectedTheme);
		const payload: CreateWorkRecordReq = {
			recordDate: value.date,
			title: value.title,
			contentMd: value.description,
			startTime: value.startTime,
			endTime: value.endTime,
		};

		if (resolvedThemeId) payload.themeId = resolvedThemeId;

		await workRecordService.createRecord(payload);

		createOpenRef.current = false;
		setCreateOpen(false);
		message.success(t("sys.record.recordSaved"));
		await reloadData();
	};

	const handleDelete = async (id: string) => {
		try {
			await workRecordService.deleteRecord(id);
			message.success(t("sys.record.recordDeleted"));
			await reloadData();
		} catch {
			// handled by interceptor
		}
	};

	const addTheme = async (theme: RecordThemeOption) => {
		const created = await workRecordService.createTheme({
			themeName: theme.label,
			color: theme.color,
		});
		const createdOption = mapThemeListToOptions([created])[0];
		setThemes((previous) => {
			const filtered = previous.filter((item) => item.value !== createdOption.value);
			return [...filtered, createdOption];
		});
		return createdOption;
	};

	const handleImport = async (file: File) => {
		const importPromise = (async () => {
			const raw = JSON.parse((await file.text()).replace(/^\uFEFF/, "")) as unknown;
			const records = parseImportRecordsPayload(raw, themes);
			if (!records.length) throw new Error("empty");

			const result = await workRecordService.importRecords({ records });
			await reloadData();
			return result;
		})();

		toast.promise(importPromise, {
			loading: t("sys.record.importLoading"),
			success: (result) => t("sys.record.importSuccess", { count: result.succeeded }),
			error: t("sys.record.importFailed"),
			position: "top-center",
		});

		try {
			await importPromise;
			createOpenRef.current = false;
			setCreateOpen(false);
		} catch {
			// Displayed by the promise toast.
		}

		return false;
	};

	const handleExport = async () => {
		if (!exportCount) {
			message.warning(t("sys.record.export.emptyRange"));
			return;
		}

		const startDate = exportRange[0].format("YYYY-MM-DD");
		const endDate = exportRange[1].format("YYYY-MM-DD");
		const range = `${startDate}_${endDate}`;
		if (exportFormat === "ai") {
			setExportLoading(true);
			setAiWeeklyReport("");
			setAiNextWeekPlan("");
			try {
				const language = i18n.resolvedLanguage === "zh_CN" ? "zh-CN" : "en-US";
				const report = await workRecordService.generateAiReport({
					startDate,
					endDate,
					reportType: "WEEKLY_REPORT",
					outputFormat: "MARKDOWN",
					language,
				});
				if (!report.trim()) throw new Error(t("sys.record.export.aiEmpty"));
				setAiWeeklyReport(report);
				setExportOpen(false);
				setAiReportOpen(true);
				message.success(t("sys.record.export.aiGenerated"));

				if (includeNextWeekPlan) {
					setAiNextWeekPlanLoading(true);
					try {
						const nextWeekPlan = await workRecordService.generateAiReport({
							startDate,
							endDate,
							reportType: "NEXT_WEEK_PLAN",
							outputFormat: "MARKDOWN",
							language,
						});
						if (!nextWeekPlan.trim()) throw new Error(t("sys.record.export.aiEmpty"));
						setAiNextWeekPlan(nextWeekPlan);
					} catch (error) {
						const errorMessage = error instanceof Error ? error.message : t("sys.api.errorMessage");
						message.error(errorMessage);
					} finally {
						setAiNextWeekPlanLoading(false);
					}
				}
			} catch (error) {
				const errorMessage = error instanceof Error ? error.message : t("sys.api.errorMessage");
				message.error(errorMessage);
			} finally {
				setExportLoading(false);
			}
			return;
		}
		const pdfWindow = exportFormat === "pdf" ? window.open("", "_blank") : null;
		if (exportFormat === "pdf" && !pdfWindow) {
			message.error(t("sys.record.export.popupBlocked"));
			return;
		}

		try {
			const summaries = await workRecordService.getCalendarSummary({ startDate, endDate });
			const dates = [
				...new Set(
					summaries
						.map(mapCalendarSummaryItem)
						.map((item) => item.date)
						.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)),
				),
			];
			const details = await Promise.all(dates.map((date) => workRecordService.getRecordsByDate(date)));
			const records = details
				.flat()
				.map(mapWorkRecordDetail)
				.sort((a, b) => a.date.localeCompare(b.date) || compareWorkRecords(a, b));
			const exported = exportRecords(records, themes, range, exportFormat, pdfWindow);
			if (!exported) throw new Error(t("sys.record.export.popupBlocked"));

			message.success(
				exportFormat === "pdf"
					? t("sys.record.export.pdfOpened")
					: t("sys.record.export.exported", { count: records.length }),
			);

			setExportOpen(false);
		} catch (error) {
			pdfWindow?.close();
			const errorMessage = error instanceof Error ? error.message : t("sys.api.errorMessage");
			message.error(errorMessage);
		}
	};

	// Keep the date panel out of updates to contributions, exports, and the day sidebar.
	const calendar = useMemo(
		() => (
			<Calendar
				value={selectedDate}
				onSelect={selectDate}
				headerRender={({ value, onChange }) => (
					<CalendarHeader>
						<Space size={2}>
							<Tooltip title={t("sys.record.previousYear")}>
								<Button
									variant="ghost"
									size="icon"
									onClick={() => {
										const previous = value.subtract(1, "year");
										onChange(previous);
										selectDate(previous);
									}}
									aria-label={t("sys.record.previousYear")}
								>
									<Icon icon="solar:double-alt-arrow-left-linear" size={20} />
								</Button>
							</Tooltip>
							<Tooltip title={t("sys.record.previousMonth")}>
								<Button
									variant="ghost"
									size="icon"
									onClick={() => {
										const previous = value.subtract(1, "month");
										onChange(previous);
										selectDate(previous);
									}}
									aria-label={t("sys.record.previousMonth")}
								>
									<Icon icon="solar:alt-arrow-left-linear" size={20} />
								</Button>
							</Tooltip>
						</Space>
						<Typography.Title level={4} style={{ margin: 0 }}>
							{i18n.resolvedLanguage === "zh_CN" ? value.format("YYYY年 M月") : value.format("MMMM YYYY")}
						</Typography.Title>
						<Space size={2}>
							<Button
								variant="outline"
								onClick={() => {
									const today = dayjs();
									onChange(today);
									selectDate(today);
								}}
							>
								{t("sys.record.today")}
							</Button>
							<Tooltip title={t("sys.record.nextMonth")}>
								<Button
									variant="ghost"
									size="icon"
									onClick={() => {
										const next = value.add(1, "month");
										onChange(next);
										selectDate(next);
									}}
									aria-label={t("sys.record.nextMonth")}
								>
									<Icon icon="solar:alt-arrow-right-linear" size={20} />
								</Button>
							</Tooltip>
							<Tooltip title={t("sys.record.nextYear")}>
								<Button
									variant="ghost"
									size="icon"
									onClick={() => {
										const next = value.add(1, "year");
										onChange(next);
										selectDate(next);
									}}
									aria-label={t("sys.record.nextYear")}
								>
									<Icon icon="solar:double-alt-arrow-right-linear" size={20} />
								</Button>
							</Tooltip>
						</Space>
					</CalendarHeader>
				)}
				fullCellRender={(date, info) => {
					if (info.type !== "date") return info.originNode;

					const key = dateKey(date);
					const dotItems = summaryByDate.get(key) ?? [];
					const holiday = holidayByDate.get(key);
					const hoverRecords = hoverRecordsByDate[key];
					const isPopoverOpen = !createOpen && openPopoverDate === key;
					const hasHiddenDots = dotItems.length > dotCapacity.full;
					const visibleDotCount = hasHiddenDots ? dotCapacity.withEllipsis : dotItems.length;
					const openCreateModal = () => {
						openCreateModalForDate(date);
					};
					const hoverContent = isPopoverOpen ? (
						<HoverContent>
							<HoverRecordList $rows={dotItems.length}>
								{!hoverRecords && (
									<HoverLoading>
										<Spin size="small" />
									</HoverLoading>
								)}
								{(hoverRecords ?? []).map((record) => {
									const theme = getRecordTheme(record.theme, themes);
									return (
										<HoverRecord key={record.id}>
											<HoverTheme $color={record.themeColor ?? theme.color}>
												{record.themeName ?? getRecordThemeLabel(theme, (translationKey) => t(translationKey))}
											</HoverTheme>
											<HoverTitle>{record.title}</HoverTitle>
										</HoverRecord>
									);
								})}
							</HoverRecordList>
							<HoverActions $single={dotItems.length === 0}>
								<Button type="button" size="sm" onClick={openCreateModal}>
									{t("sys.record.new")}
								</Button>
								{dotItems.length > 0 && (
									<Button type="button" size="sm" variant="outline" onClick={() => goDayDetail(key)}>
										{t("sys.record.dayDetail")}
									</Button>
								)}
							</HoverActions>
						</HoverContent>
					) : null;

					const cell = (
						<DateCell
							data-record-date-cell="true"
							$selected={date.isSame(selectedDate, "day")}
							$today={key === todayKey}
							$outside={!date.isSame(selectedDate, "month")}
							onClick={() => {
								if (createOpenRef.current) return;
								if (isPopoverOpen) {
									setOpenPopoverDate(null);
									return;
								}
								openDatePopover(key);
							}}
						>
							<DateNumber>{date.date()}</DateNumber>
							{holiday && (
								<HolidayBadge $offDay={holiday.isOffDay} title={holiday.name}>
									{holiday.isOffDay ? t("sys.record.holidayOff") : t("sys.record.holidayWork")}
								</HolidayBadge>
							)}
							<CellRecords data-record-dots="true" aria-label={t("sys.record.viewDate", { date: key })}>
								{dotItems.slice(0, visibleDotCount).map((record) => (
									<i key={record.id} aria-hidden="true" style={{ background: record.color }} />
								))}
								{dotItems.length > visibleDotCount && <span aria-hidden="true">…</span>}
							</CellRecords>
						</DateCell>
					);

					return isPopoverOpen ? (
						<Popover
							key={key}
							content={hoverContent}
							title={
								<PopoverTitle>
									<span>{`${key} · ${t("sys.record.dayRecordCount", { count: dotItems.length })}`}</span>
									<PopoverCloseButton
										type="button"
										aria-label={i18n.resolvedLanguage === "zh_CN" ? "关闭浮窗" : "Close popover"}
										onPointerDown={(event) => event.stopPropagation()}
										onClick={(event) => {
											event.stopPropagation();
											setOpenPopoverDate(null);
										}}
									>
										×
									</PopoverCloseButton>
								</PopoverTitle>
							}
							trigger={[]}
							open
							placement="top"
							overlayClassName="record-date-popover"
							onOpenChange={(open) => {
								if (!open) setOpenPopoverDate(null);
							}}
						>
							{cell}
						</Popover>
					) : (
						cell
					);
				}}
			/>
		),
		[
			selectedDate,
			selectDate,
			t,
			i18n.resolvedLanguage,
			summaryByDate,
			hoverRecordsByDate,
			createOpen,
			openPopoverDate,
			dotCapacity,
			themes,
			todayKey,
			openCreateModalForDate,
			goDayDetail,
			openDatePopover,
		],
	);

	return (
		<Page>
			<Flex justify="space-between" align="center" gap={16} wrap>
				<div>
					<Typography.Title level={3} style={{ margin: 0 }}>
						{t("sys.record.title")}
					</Typography.Title>
					<Typography.Text type="secondary">{t("sys.record.subtitle")}</Typography.Text>
				</div>
				<PageActions wrap>
					<Button variant="outline" onClick={() => setExportOpen(true)}>
						<Icon icon="solar:download-bold-duotone" size={18} />
						{t("sys.record.exportRecords")}
					</Button>
				</PageActions>
			</Flex>

			<TodoPanel themes={themes} onCompleted={handleTodoCompleted} />

			<Workspace>
				<CalendarCard ref={calendarCardRef} styles={{ body: { padding: isMobile ? "8px 8px 4px" : "12px 16px 8px" } }}>
					<CalendarLoadingMask $show={calendarLoading}>
						<Spin size="large" />
					</CalendarLoadingMask>
					{calendar}
				</CalendarCard>

				{!isMobile && (
					<DayRecordCard
						data-todo-fly-target="true"
						title={
							<DayCardTitle>
								<span>
									{i18n.resolvedLanguage === "zh_CN"
										? selectedDate.format("M月D日 · dddd")
										: selectedDate.format("MMMM D · dddd")}
								</span>
								<Button
									variant="link"
									size="sm"
									onClick={() =>
										navigate(`/record/day/${dateKey(selectedDate)}`, { state: { selectedDate: selectedDateKey } })
									}
								>
									{t("sys.record.viewAllToday")}
								</Button>
							</DayCardTitle>
						}
						extra={
							<Button onClick={() => openCreateModalForDate(selectedDate)}>
								<Icon icon="solar:add-circle-bold" size={18} />
								{t("sys.record.new")}
							</Button>
						}
					>
						<RecordList
							records={dayRecords}
							themes={themes}
							enablePagination
							pageSize={5}
							highlightId={highlight?.id}
							highlightMode={highlight?.mode}
							onSelect={(record) =>
								navigate(`/record/detail/${record.id}`, { state: { from: "calendar", selectedDate: selectedDateKey } })
							}
							onDelete={(id) => {
								void handleDelete(id);
							}}
						/>
						<DayLoadingMask $show={dayLoading}>
							<Spin size="large" />
						</DayLoadingMask>
					</DayRecordCard>
				)}
			</Workspace>

			<ContributionGraph
				items={contributions}
				loading={contributionsLoading}
				year={contributionYear}
				years={contributionYears}
				onYearChange={setContributionYear}
				onDateSelect={openDatePopover}
			/>

			<RecordFormModal
				open={createOpen}
				date={selectedDate}
				themes={themes}
				onCancel={() => {
					createOpenRef.current = false;
					setCreateOpen(false);
				}}
				onAddTheme={addTheme}
				onImport={handleImport}
				onCreate={handleCreate}
			/>

			<ExportModal
				open={exportOpen}
				loading={exportLoading}
				includeNextWeekPlan={includeNextWeekPlan}
				range={exportRange}
				format={exportFormat}
				count={exportCount}
				onRangeChange={setExportRange}
				onFormatChange={setExportFormat}
				onIncludeNextWeekPlanChange={setIncludeNextWeekPlan}
				onCancel={() => setExportOpen(false)}
				onExport={() => {
					void handleExport();
				}}
			/>

			<AiReportModal
				open={aiReportOpen}
				weeklyReport={aiWeeklyReport}
				nextWeekPlan={aiNextWeekPlan}
				showNextWeekPlan={includeNextWeekPlan}
				nextWeekPlanLoading={aiNextWeekPlanLoading}
				onClose={() => setAiReportOpen(false)}
			/>
		</Page>
	);
}

const Page = styled.div`
	display: flex;
	flex-direction: column;
	gap: 16px;
`;
const Workspace = styled.div`display: grid; grid-template-columns: minmax(0, 1fr) 360px; align-items: stretch; gap: 24px; @media (max-width: 1100px) { grid-template-columns: minmax(0, 1fr); }`;
const PageActions = styled(Space)`
	@media (min-width: 1101px) {
		padding-right: 24px;
	}
`;
const CalendarHeader = styled.div`
	display: grid;
	grid-template-columns: 1fr auto 1fr;
	align-items: center;
	column-gap: 6px;
	padding: 2px 0 10px;
	> :last-child { justify-self: end; }
	.ant-typography { white-space: nowrap; }
	@media (max-width: 767px) {
		grid-template-columns: auto minmax(0, 1fr) auto;
		column-gap: 2px;
		.ant-typography {
			justify-self: center;
			font-size: 15px;
		}
		.ant-space { gap: 0 !important; }
		button {
			width: 28px;
			height: 28px;
			min-width: 28px;
			padding-inline: 0;
		}
		> :last-child > .ant-space-item:first-child button {
			width: auto;
			padding-inline: 5px;
			font-size: 12px;
		}
	}
`;
const DayCardTitle = styled.div`display: flex; flex-direction: column; align-items: flex-start; line-height: 1.3; button { height: auto; padding: 2px 0 0; font-weight: 400; }`;
const DayRecordCard = styled(Card)`
	position: relative;
	height: 100%;
	min-height: 0;
	display: flex;
	flex-direction: column;
	.ant-card-head { flex: none; }
	.ant-card-body { display: flex; flex: 1; min-height: 0; flex-direction: column; }
`;
const DayLoadingMask = styled.div<{ $show: boolean }>`
	position: absolute;
	inset: 0;
	z-index: 3;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: inherit;
	background: rgb(255 255 255 / 58%);
	opacity: ${({ $show }) => ($show ? 1 : 0)};
	visibility: ${({ $show }) => ($show ? "visible" : "hidden")};
	pointer-events: ${({ $show }) => ($show ? "auto" : "none")};
	transition: opacity 120ms ease;
`;
const CalendarCard = styled(Card)`
	position: relative;
	.ant-card-body {
		position: relative;
		contain: layout paint;
	}
	.ant-picker-content thead th { text-align: center !important; }
	.ant-picker-calendar-date {
		height: auto !important;
		width: calc(100% - 6px);
		margin: 3px auto !important;
		padding: 0 !important;
		border: 0 !important;
	}
	.ant-picker-calendar-date-content { height: auto !important; overflow: hidden !important; }
	.ant-picker-cell::before { display: none !important; }
	@media (max-width: 767px) {
		.ant-picker-calendar-date {
			width: calc(100% - 4px);
			margin: 2px auto !important;
		}
	}
`;
const CalendarLoadingMask = styled.div<{ $show: boolean }>`
	position: absolute;
	inset: 0;
	z-index: 3;
	display: flex;
	align-items: center;
	justify-content: center;
	background: rgb(255 255 255 / 42%);
	opacity: ${({ $show }) => ($show ? 1 : 0)};
	visibility: ${({ $show }) => ($show ? "visible" : "hidden")};
	pointer-events: none;
	transition: opacity 120ms ease;
`;
const DateCell = styled.div<{ $selected: boolean; $today: boolean; $outside: boolean }>`
	position: relative;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	width: 100%;
	height: clamp(54px, 5vw, 68px);
	padding: 7px 9px;
	overflow: hidden;
	border: 1px solid ${({ $selected }) => ($selected ? themeVars.colors.palette.primary.default : "transparent")};
	border-radius: 12px;
	background: ${({ $selected }) =>
		$selected ? `color-mix(in srgb, ${themeVars.colors.palette.primary.default} 16%, transparent)` : "transparent"};
	opacity: ${({ $outside }) => ($outside ? 0.4 : 1)};
	transition: background 120ms ease, border-color 120ms ease;
	&:hover {
		border-color: ${({ $selected }) =>
			$selected
				? themeVars.colors.palette.primary.default
				: `color-mix(in srgb, ${themeVars.colors.palette.primary.default} 24%, transparent)`};
		background: ${({ $selected }) =>
			$selected
				? `color-mix(in srgb, ${themeVars.colors.palette.primary.default} 16%, transparent)`
				: `color-mix(in srgb, ${themeVars.colors.palette.primary.default} 9%, transparent)`};
	}
	&:hover button { opacity: 1; }
	${({ $today, $selected }) =>
		$today
			? `> span:first-child { color: white; background: ${themeVars.colors.palette.primary.default}; ${$selected ? "box-shadow: 0 0 0 1px color-mix(in srgb, white 35%, transparent);" : ""} }`
			: ""}
	@media (max-width: 767px) { padding: 5px; border-radius: 8px; }
`;
const DateNumber = styled.span`
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: clamp(18px, 2.1vw, 28px);
	height: clamp(18px, 2.1vw, 28px);
	flex: none;
	border-radius: 50%;
	font-size: clamp(11px, 0.9vw, 14px);
	font-weight: 600;
	line-height: 1;
	@media (max-width: 767px) {
		width: 20px;
		height: 20px;
		font-size: 12px;
	}
`;
const HolidayBadge = styled.span<{ $offDay: boolean }>`
	position: absolute;
	top: 4px;
	right: 7px;
	font-size: 11px;
	font-weight: 600;
	line-height: 1;
	color: ${({ $offDay }) => ($offDay ? themeVars.colors.palette.primary.default : themeVars.colors.text.disabled)};
	@media (max-width: 767px) { top: 3px; right: 4px; font-size: 10px; }
`;
const HoverContent = styled.div`
	display: flex;
	flex-direction: column;
	gap: 8px;
`;
const PopoverTitle = styled.div`
	display: flex;
	min-width: 0;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
`;
const PopoverCloseButton = styled(Button)`
	display: inline-flex;
	width: 22px;
	height: 22px;
	flex: none;
	align-items: center;
	justify-content: center;
	padding: 0;
	border: 0;
	border-radius: 50%;
	color: ${themeVars.colors.text.secondary};
	font: inherit;
	font-size: 20px;
	font-weight: 400;
	line-height: 1;
	background: transparent;
	box-shadow: none;
	cursor: pointer;
	transition: color 120ms ease, background 120ms ease;
	&:hover {
		color: ${themeVars.colors.text.primary};
		background: color-mix(in srgb, ${themeVars.colors.text.primary} 8%, transparent);
	}
	&:focus-visible {
		outline: 2px solid ${themeVars.colors.palette.primary.default};
		outline-offset: 1px;
	}
`;
const HoverRecordList = styled.div<{ $rows: number }>`
	position: relative;
	display: flex;
	width: 260px;
	height: ${({ $rows }) => `${Math.min(Math.max($rows, 1), 8) * 32 - 8}px`};
	flex-direction: column;
	gap: 8px;
	overflow-y: auto;
	@media (max-width: 767px) { width: min(260px, calc(100vw - 56px)); }
`;
const HoverActions = styled.div<{ $single: boolean }>`
	display: flex;
	justify-content: ${({ $single }) => ($single ? "center" : "stretch")};
	gap: 8px;
	> button {
		flex: ${({ $single }) => ($single ? "0 0 132px" : "1")};
		font-size: 14px;
	}
`;
const HoverLoading = styled.div`
	position: absolute;
	inset: 0;
	z-index: 2;
	display: flex;
	align-items: center;
	justify-content: center;
	background: ${themeVars.colors.background.paper};
`;
const HoverRecord = styled.div`display: grid; min-height: 24px; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px;`;
const HoverTheme = styled.span<{ $color: string }>`
	max-width: 90px;
	padding: 2px 7px;
	overflow: hidden;
	border-radius: 999px;
	color: ${({ $color }) => $color};
	font-size: 11px;
	font-weight: 600;
	line-height: 18px;
	text-overflow: ellipsis;
	white-space: nowrap;
	background: ${({ $color }) => `color-mix(in srgb, ${$color} 12%, white)`};
`;
const HoverTitle = styled.span`overflow: hidden; color: ${themeVars.colors.text.primary}; font-size: 13px; line-height: 20px; text-overflow: ellipsis; white-space: nowrap;`;
const CellRecords = styled.div`
	--record-dot-size: clamp(4px, 0.45vw, 7px);
	--record-ellipsis-width: 11px;
	margin-top: auto;
	display: flex;
	min-height: 14px;
	align-items: center;
	justify-content: flex-start;
	gap: clamp(2px, 0.28vw, 4px);
	overflow: hidden;
	color: ${themeVars.colors.text.secondary};
	font-size: 11px;
	line-height: 1;
	pointer-events: auto;
	i {
		display: block;
		width: var(--record-dot-size);
		height: var(--record-dot-size);
		flex: none;
		border-radius: 50%;
	}
	span {
		height: 10px;
		flex: none;
		color: ${themeVars.colors.text.secondary};
		font-size: clamp(10px, 0.85vw, 13px);
		line-height: 1;
	}
	@media (max-width: 767px) {
		--record-dot-size: 5px;
		min-height: 10px;
		gap: 3px;
		i { width: 5px; height: 5px; }
		span { font-size: 11px; }
	}
`;
