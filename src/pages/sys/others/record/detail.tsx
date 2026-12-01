import { Card, Empty, Flex, message, Space, Tag, Typography } from "antd";
import dayjs from "dayjs";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import workRecordService from "@/api/services/workRecordService";
import { Icon } from "@/components/icon";
import { Button } from "@/ui/button";
import { mapThemeListToOptions, mapWorkRecordDetail, resolveThemeIdByThemeValue } from "./api-adapter";
import { Markdown } from "./markdown";
import { type EditRecordFormPayload, RecordFormModal } from "./record-form-modal";
import { getRecordTimeLabel, type RecordThemeOption, type WorkRecord } from "./types";

type RecordDetailLocationState = {
	from?: "calendar" | "day";
	selectedDate?: string;
};

export default function RecordDetailPage() {
	const { t } = useTranslation();
	const { id } = useParams();
	const navigate = useNavigate();
	const location = useLocation();
	const locationState = location.state as RecordDetailLocationState | null;

	const [record, setRecord] = useState<WorkRecord | null>(null);
	const [loading, setLoading] = useState(true);
	const [themes, setThemes] = useState<RecordThemeOption[]>([]);
	const [editOpen, setEditOpen] = useState(false);

	const goBack = () => {
		const selectedDate = locationState?.selectedDate ?? record?.date;
		if (record && locationState?.from === "day") {
			navigate(`/record/day/${record.date}`, { state: { selectedDate } });
			return;
		}
		navigate("/record", { state: selectedDate ? { selectedDate } : undefined });
	};

	const openEdit = async () => {
		try {
			setThemes(mapThemeListToOptions(await workRecordService.getThemes()));
			setEditOpen(true);
		} catch {
			// handled by interceptor
		}
	};

	const addTheme = async (theme: RecordThemeOption) => {
		const created = await workRecordService.createTheme({ themeName: theme.label, color: theme.color });
		const createdOption = mapThemeListToOptions([created])[0];
		setThemes((previous) => [...previous.filter((item) => item.value !== createdOption.value), createdOption]);
		return createdOption;
	};

	const handleEditSubmit = async (value: EditRecordFormPayload) => {
		if (!id || !record) return;
		const themeId = resolveThemeIdByThemeValue(value.theme) ?? record.themeId;
		if (!themeId) {
			message.error(t("sys.record.form.theme"));
			throw new Error("theme required");
		}
		await workRecordService.updateRecord(id, {
			recordDate: value.date,
			title: value.title,
			themeId,
			startTime: value.startTime,
			endTime: value.endTime,
			contentMd: value.description ?? null,
		});
		setRecord(mapWorkRecordDetail(await workRecordService.getRecordDetail(id)));
		setEditOpen(false);
		message.success(t("sys.record.edit.saved"));
	};

	useEffect(() => {
		if (!id) {
			setLoading(false);
			setRecord(null);
			return;
		}

		let active = true;
		setLoading(true);

		void workRecordService
			.getRecordDetail(id)
			.then((data) => {
				if (!active) return;
				setRecord(mapWorkRecordDetail(data));
			})
			.catch(() => {
				if (!active) return;
				setRecord(null);
			})
			.finally(() => {
				if (!active) return;
				setLoading(false);
			});

		return () => {
			active = false;
		};
	}, [id]);

	if (!loading && !record)
		return (
			<Card>
				<Empty description={t("sys.record.recordMissing")}>
					<Button onClick={goBack}>{t("sys.record.backCalendar")}</Button>
				</Empty>
			</Card>
		);

	return (
		<div>
			<Flex align="center" gap={12} style={{ marginBottom: 20 }}>
				<Button
					variant="ghost"
					size="icon"
					onClick={goBack}
					aria-label={locationState?.from === "day" ? t("sys.record.backDay") : t("sys.record.backCalendar")}
				>
					<Icon icon="solar:arrow-left-linear" size={22} />
				</Button>
				<Typography.Title level={3} style={{ margin: 0 }}>
					{t("sys.record.detailTitle")}
				</Typography.Title>
				<div style={{ flex: 1 }} />
				{record && (
					<Button variant="outline" onClick={() => void openEdit()}>
						<Icon icon="solar:pen-bold" size={18} />
						{t("sys.record.edit.button")}
					</Button>
				)}
			</Flex>
			<Card loading={loading}>
				{record && (
					<Space direction="vertical" size="large" style={{ width: "100%" }}>
						<Space wrap>
							<Tag color={record.themeColor ?? "#64748b"}>{record.themeName ?? t("sys.record.themes.other")}</Tag>
							<Typography.Text type="secondary">
								{record.date} · {getRecordTimeLabel(record, t)}
							</Typography.Text>
						</Space>
						<Typography.Title level={2} style={{ margin: 0 }}>
							{record.title}
						</Typography.Title>
						{record.description ? (
							<Markdown>{record.description}</Markdown>
						) : (
							<Typography.Text type="secondary">{t("sys.record.noDetails")}</Typography.Text>
						)}
					</Space>
				)}
			</Card>
			{record && (
				<RecordFormModal
					open={editOpen}
					mode="edit"
					date={dayjs(record.date)}
					themes={themes}
					initialValues={{
						date: record.date,
						title: record.title,
						theme: record.theme || undefined,
						description: record.description,
						startTime: record.startTime,
						endTime: record.endTime,
					}}
					onCancel={() => setEditOpen(false)}
					onAddTheme={addTheme}
					onSubmit={handleEditSubmit}
				/>
			)}
		</div>
	);
}

