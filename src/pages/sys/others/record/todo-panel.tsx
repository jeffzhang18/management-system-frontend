import {
	closestCenter,
	DndContext,
	type DragEndEvent,
	KeyboardSensor,
	PointerSensor,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Card, message, Select, Spin } from "antd";
import dayjs from "dayjs";
import { ArrowUp, Check, ChevronDown, ChevronUp, GripVertical, Pin, Trash2, X } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import styled, { createGlobalStyle } from "styled-components";
import type { WorkRecordDetail, WorkRecordTodoDetail } from "@/api/services/workRecordService";
import workRecordService from "@/api/services/workRecordService";
import { themeVars } from "@/theme/theme.css";
import { resolveThemeIdByThemeValue } from "./api-adapter";
import { prepareTodoFlight } from "./todo-flight";
import { getTodoIds, moveTodoWithinGroup, removeTodo, replaceTodo, sortTodos, splitTodos } from "./todo-utils";
import { getRecordThemeLabel, type RecordThemeOption } from "./types";

const MAX_OPEN_TODOS = 100;
const COMPLETE_ANIMATION_MS = 320;

interface Props {
	themes: RecordThemeOption[];
	onCompleted: (record: WorkRecordDetail, flying: boolean) => void;
}

interface RowProps {
	todo: WorkRecordTodoDetail;
	themes: RecordThemeOption[];
	busy: boolean;
	completing: boolean;
	editing: boolean;
	editTitle: string;
	editTheme?: string;
	onEditTitleChange: (value: string) => void;
	onEditThemeChange: (value?: string) => void;
	onStartEdit: (todo: WorkRecordTodoDetail) => void;
	onSaveEdit: (todo: WorkRecordTodoDetail) => void;
	onCancelEdit: () => void;
	onTogglePin: (todo: WorkRecordTodoDetail) => void;
	onComplete: (todo: WorkRecordTodoDetail) => void;
	onDelete: (todo: WorkRecordTodoDetail) => void;
}

const isPlainEnter = (event: KeyboardEvent) => event.key === "Enter" && !event.nativeEvent.isComposing;

function TodoRow({
	todo,
	themes,
	busy,
	completing,
	editing,
	editTitle,
	editTheme,
	onEditTitleChange,
	onEditThemeChange,
	onStartEdit,
	onSaveEdit,
	onCancelEdit,
	onTogglePin,
	onComplete,
	onDelete,
}: RowProps) {
	const { t } = useTranslation();
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
		id: todo.id,
		disabled: editing || completing,
	});
	const style: CSSProperties = { transform: CSS.Transform.toString(transform), transition };
	const themeOption = themes.find((theme) => theme.value === String(todo.themeId));
	const themeLabel = themeOption ? getRecordThemeLabel(themeOption, t) : todo.theme?.themeName;
	const themeColor = themeOption?.color ?? todo.theme?.color ?? "#64748b";

	return (
		<Row
			ref={setNodeRef}
			style={style}
			data-todo-id={todo.id}
			data-dragging={isDragging || undefined}
			data-pinned={todo.isPinned || undefined}
			data-completing={completing || undefined}
		>
			<DragHandle type="button" aria-label={t("sys.record.todo.drag")} disabled={editing || completing} {...attributes} {...listeners}>
				<GripVertical size={16} />
			</DragHandle>
			<CompleteButton
				type="button"
				disabled={busy || editing}
				aria-label={t("sys.record.todo.complete")}
				onClick={() => onComplete(todo)}
			>
				<Check size={14} strokeWidth={3} />
			</CompleteButton>
			{editing ? (
				<EditArea>
					<EditInput
						autoFocus
						maxLength={200}
						value={editTitle}
						onChange={(event) => onEditTitleChange(event.target.value)}
						onKeyDown={(event) => {
							if (isPlainEnter(event)) onSaveEdit(todo);
							if (event.key === "Escape") onCancelEdit();
						}}
					/>
					<ThemeSelect themes={themes} value={editTheme} onChange={onEditThemeChange} />
					<IconButton type="button" disabled={busy} onClick={() => onSaveEdit(todo)} aria-label={t("sys.record.todo.save")}>
						<Check size={16} />
					</IconButton>
					<IconButton type="button" onClick={onCancelEdit} aria-label={t("sys.record.todo.cancel")}>
						<X size={16} />
					</IconButton>
				</EditArea>
			) : (
				<>
					<TitleButton
						type="button"
						disabled={busy || completing}
						aria-label={t("sys.record.todo.edit")}
						onClick={() => onStartEdit(todo)}
					>
						{todo.title}
					</TitleButton>
					{themeLabel && (
						<ThemeBadge $color={themeColor}>
							<i />
							{themeLabel}
						</ThemeBadge>
					)}
					<Actions data-pinned={todo.isPinned || undefined}>
						<IconButton
							type="button"
							className="pin-button"
							data-active={todo.isPinned || undefined}
							disabled={busy || completing}
							onClick={() => onTogglePin(todo)}
							aria-pressed={todo.isPinned}
							aria-label={todo.isPinned ? t("sys.record.todo.unpin") : t("sys.record.todo.pin")}
						>
							<Pin size={16} className={todo.isPinned ? "fill-current" : undefined} />
						</IconButton>
						<IconButton
							type="button"
							className="delete-button"
							disabled={busy || completing}
							onClick={() => onDelete(todo)}
							aria-label={t("sys.record.todo.delete")}
						>
							<Trash2 size={16} />
						</IconButton>
					</Actions>
				</>
			)}
		</Row>
	);
}

function ThemeSelect({
	themes,
	value,
	onChange,
}: {
	themes: RecordThemeOption[];
	value?: string;
	onChange: (value?: string) => void;
}) {
	const { t } = useTranslation();
	const options = themes.map((theme) => ({
		value: theme.value,
		label: getRecordThemeLabel(theme, t),
		color: theme.color,
	}));
	return (
		<>
			<ThemeSelectStyle />
			<Select
				allowClear
				size="small"
				variant="borderless"
				className="todo-theme-select"
				popupClassName="todo-theme-dropdown"
				popupMatchSelectWidth={false}
				value={value}
				placeholder={t("sys.record.todo.themePlaceholder")}
				onChange={(next) => onChange(next)}
				options={options}
				labelRender={({ value: selected }) => {
					const current = options.find((option) => option.value === selected);
					if (!current) return null;
					return (
						<ThemeOption $color={current.color}>
							<i />
							{current.label}
						</ThemeOption>
					);
				}}
				optionRender={(option) => (
					<ThemeOption $color={option.data.color}>
						<i />
						{option.label}
					</ThemeOption>
				)}
			/>
		</>
	);
}

export function TodoPanel({ themes, onCompleted }: Props) {
	const { t } = useTranslation();
	const [todos, setTodos] = useState<WorkRecordTodoDetail[]>([]);
	const [loading, setLoading] = useState(true);
	const [newTitle, setNewTitle] = useState("");
	const [newTheme, setNewTheme] = useState<string>();
	const defaultThemeApplied = useRef(false);
	const [adding, setAdding] = useState(false);
	const [editingId, setEditingId] = useState<number | null>(null);
	const [editTitle, setEditTitle] = useState("");
	const [editTheme, setEditTheme] = useState<string>();
	const [busyIds, setBusyIds] = useState<number[]>([]);
	const [completingIds, setCompletingIds] = useState<number[]>([]);
	const [collapsed, setCollapsed] = useState(true);
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
		useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
	);
	const { pinned, unpinned } = useMemo(() => splitTodos(todos), [todos]);
	const limitReached = todos.length >= MAX_OPEN_TODOS;
	const canAdd = Boolean(newTitle.trim()) && !adding && !limitReached;

	useEffect(() => {
		if (defaultThemeApplied.current) return;
		const developmentTheme = themes.find(
			(theme) => theme.themeKey === "development" || theme.value === "development" || theme.label === "开发",
		);
		if (!developmentTheme) return;
		defaultThemeApplied.current = true;
		setNewTheme(developmentTheme.value);
	}, [themes]);

	useEffect(() => {
		let active = true;
		void workRecordService
			.getTodos()
			.then((data) => {
				if (active) setTodos(sortTodos(data));
			})
			.catch(() => {
				// handled by interceptor
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, []);

	const runBusy = async (id: number, task: () => Promise<void>) => {
		setBusyIds((previous) => [...previous, id]);
		try {
			await task();
		} finally {
			setBusyIds((previous) => previous.filter((item) => item !== id));
		}
	};

	const handleAdd = async () => {
		const title = newTitle.trim();
		if (!title || adding || limitReached) return;
		setAdding(true);
		try {
			const themeId = resolveThemeIdByThemeValue(newTheme);
			const created = await workRecordService.createTodo({ title, ...(themeId ? { themeId } : {}) });
			setTodos((previous) => sortTodos([...previous, created]));
			setNewTitle("");
		} catch {
			// handled by interceptor
		} finally {
			setAdding(false);
		}
	};

	const handleStartEdit = (todo: WorkRecordTodoDetail) => {
		setEditingId(todo.id);
		setEditTitle(todo.title);
		setEditTheme(todo.themeId ? String(todo.themeId) : undefined);
	};

	const handleSaveEdit = (todo: WorkRecordTodoDetail) =>
		runBusy(todo.id, async () => {
			const title = editTitle.trim();
			if (!title) {
				message.warning(t("sys.record.todo.titleRequired"));
				return;
			}
			try {
				const updated = await workRecordService.updateTodo(todo.id, {
					title,
					themeId: resolveThemeIdByThemeValue(editTheme) ?? null,
				});
				setTodos((previous) => replaceTodo(previous, updated));
				setEditingId(null);
			} catch {
				// handled by interceptor
			}
		});

	const handleTogglePin = (todo: WorkRecordTodoDetail) =>
		runBusy(todo.id, async () => {
			try {
				const updated = await workRecordService.updateTodo(todo.id, { title: todo.title, isPinned: !todo.isPinned });
				setTodos((previous) => replaceTodo(previous, updated));
			} catch {
				// handled by interceptor
			}
		});

	const handleDelete = (todo: WorkRecordTodoDetail) =>
		runBusy(todo.id, async () => {
			try {
				await workRecordService.deleteTodo(todo.id);
				setTodos((previous) => removeTodo(previous, todo.id));
				if (editingId === todo.id) setEditingId(null);
			} catch {
				// handled by interceptor
			}
		});

	const handleComplete = (todo: WorkRecordTodoDetail) =>
		runBusy(todo.id, async () => {
			const recordDate = dayjs().format("YYYY-MM-DD");
			const flightColor =
				themes.find((theme) => theme.value === String(todo.themeId))?.color ?? todo.theme?.color ?? "#64748b";
			const playFlight = prepareTodoFlight({ todoId: todo.id, label: todo.title, color: flightColor });
			setCompletingIds((previous) => [...previous, todo.id]);
			let completedRecord: WorkRecordDetail;
			try {
				completedRecord = (await workRecordService.completeTodo(todo.id, { recordDate })).record;
			} catch {
				setCompletingIds((previous) => previous.filter((item) => item !== todo.id));
				return;
			}
			message.success(t("sys.record.todo.completed", { date: recordDate }));
			let land: (() => Promise<void>) | undefined;
			if (playFlight) {
				land = await playFlight();
			} else {
				await new Promise((resolve) => setTimeout(resolve, COMPLETE_ANIMATION_MS));
			}
			setTodos((previous) => removeTodo(previous, todo.id));
			setCompletingIds((previous) => previous.filter((item) => item !== todo.id));
			onCompleted(completedRecord, Boolean(land));
			void land?.();
		});

	const handleDragEnd = async ({ active, over }: DragEndEvent) => {
		if (!over) return;
		const next = moveTodoWithinGroup(todos, Number(active.id), Number(over.id));
		if (!next) return;
		const previous = todos;
		setTodos(next);
		try {
			setTodos(sortTodos(await workRecordService.reorderTodos(getTodoIds(next))));
		} catch {
			setTodos(previous);
		}
	};

	const renderRows = (items: WorkRecordTodoDetail[]) => (
		<SortableContext items={items.map((todo) => todo.id)} strategy={verticalListSortingStrategy}>
			{items.map((todo) => (
				<TodoRow
					key={todo.id}
					todo={todo}
					themes={themes}
					busy={busyIds.includes(todo.id)}
					completing={completingIds.includes(todo.id)}
					editing={editingId === todo.id}
					editTitle={editTitle}
					editTheme={editTheme}
					onEditTitleChange={setEditTitle}
					onEditThemeChange={setEditTheme}
					onStartEdit={handleStartEdit}
					onSaveEdit={(item) => void handleSaveEdit(item)}
					onCancelEdit={() => setEditingId(null)}
					onTogglePin={(item) => void handleTogglePin(item)}
					onComplete={(item) => void handleComplete(item)}
					onDelete={(item) => void handleDelete(item)}
				/>
			))}
		</SortableContext>
	);

	return (
		<PanelCard
			data-collapsed={collapsed || undefined}
			onClick={(event) => {
				if ((event.target as Element).closest(".ant-card-head")) setCollapsed((previous) => !previous);
			}}
			title={
				<PanelTitle>
					<span>{t("sys.record.todo.title")}</span>
					{todos.length > 0 && <CountBadge>{todos.length}</CountBadge>}
				</PanelTitle>
			}
			extra={
				<IconButton
					type="button"
					aria-expanded={!collapsed}
					aria-label={collapsed ? t("sys.record.todo.expand") : t("sys.record.todo.collapse")}
				>
					{collapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
				</IconButton>
			}
			styles={{ body: collapsed ? { display: "none" } : { padding: "8px 12px 12px" } }}
		>
			{(loading || todos.length > 0) && (
				<Scroller>
					<Spin spinning={loading}>
						<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => void handleDragEnd(event)}>
							{renderRows(pinned)}
							{pinned.length > 0 && unpinned.length > 0 && <GroupDivider />}
							{renderRows(unpinned)}
						</DndContext>
					</Spin>
				</Scroller>
			)}
			<AddRow data-filled={newTitle.trim() ? true : undefined}>
				<AddMarker aria-hidden="true" />
				<AddInput
					maxLength={200}
					value={newTitle}
					disabled={limitReached}
					placeholder={limitReached ? t("sys.record.todo.limitReached") : t("sys.record.todo.placeholder")}
					onChange={(event) => setNewTitle(event.target.value)}
					onKeyDown={(event) => {
						if (isPlainEnter(event)) void handleAdd();
					}}
				/>
				<ThemeSelect themes={themes} value={newTheme} onChange={setNewTheme} />
				<SubmitButton type="button" disabled={!canAdd} onClick={() => void handleAdd()} aria-label={t("sys.record.todo.add")}>
					<ArrowUp size={16} strokeWidth={2.5} />
				</SubmitButton>
			</AddRow>
		</PanelCard>
	);
}

export default TodoPanel;

const PanelCard = styled(Card)`
	.ant-card-head { min-height: 44px; padding-inline: 16px; cursor: pointer; user-select: none; }
	.ant-card-head-title { padding-block: 10px; }
	.ant-card-extra { padding-block: 0; }
	&[data-collapsed="true"] .ant-card-head { border-bottom: 0; }
`;
const PanelTitle = styled.div`
	display: flex;
	align-items: center;
	gap: 8px;
`;
const CountBadge = styled.span`
	min-width: 20px;
	padding: 0 6px;
	border-radius: 999px;
	color: ${themeVars.colors.palette.primary.default};
	font-size: 12px;
	font-weight: 600;
	line-height: 20px;
	text-align: center;
	background: color-mix(in srgb, ${themeVars.colors.palette.primary.default} 12%, transparent);
`;
const ThemeOption = styled.span<{ $color: string }>`
	display: inline-flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
	i { width: 8px; height: 8px; flex: none; border-radius: 50%; background: ${({ $color }) => $color}; }
`;
const ThemeSelectStyle = createGlobalStyle`
	.todo-theme-select.ant-select.ant-select-single.ant-select-sm .ant-select-selector {
		padding: 0 10px;
		border-radius: 999px;
		background: transparent;
		transition: background 140ms ease;
	}
	.todo-theme-select.ant-select.ant-select-single.ant-select-sm:hover .ant-select-selector,
	.todo-theme-select.ant-select.ant-select-single.ant-select-sm.ant-select-focused .ant-select-selector,
	.todo-theme-select.ant-select.ant-select-single.ant-select-sm.ant-select-open .ant-select-selector {
		background: color-mix(in srgb, ${themeVars.colors.text.secondary} 8%, transparent);
	}
	.todo-theme-select.ant-select .ant-select-arrow,
	.todo-theme-select.ant-select .ant-select-clear { inset-inline-end: 8px; }
	.todo-theme-dropdown.ant-select-dropdown {
		min-width: 132px;
		padding: 6px;
		border-radius: 12px;
		box-shadow: 0 8px 24px rgb(0 0 0 / 12%);
	}
	.todo-theme-dropdown .ant-select-item {
		min-height: 34px;
		padding: 6px 10px;
		border-radius: 8px;
	}
	.todo-theme-dropdown .ant-select-item + .ant-select-item { margin-top: 2px; }
	.todo-theme-dropdown .ant-select-item-option-active:not(.ant-select-item-option-disabled) {
		background: color-mix(in srgb, ${themeVars.colors.text.secondary} 9%, transparent);
	}
	.todo-theme-dropdown .ant-select-item-option-selected:not(.ant-select-item-option-disabled) {
		font-weight: 600;
		background: color-mix(in srgb, ${themeVars.colors.palette.primary.default} 10%, transparent);
	}
`;
const AddRow = styled.div`
	display: flex;
	align-items: center;
	gap: 8px;
	height: 44px;
	padding: 0 8px 0 29px;
	border: 1px solid color-mix(in srgb, ${themeVars.colors.text.secondary} 22%, transparent);
	border-radius: 10px;
	transition: border-color 140ms ease, box-shadow 140ms ease;
	.todo-theme-select { width: 112px; flex: none; opacity: 0; transition: opacity 140ms ease; }
	&:focus-within, &[data-filled="true"] {
		border-color: ${themeVars.colors.palette.primary.default};
		box-shadow: 0 0 0 3px color-mix(in srgb, ${themeVars.colors.palette.primary.default} 12%, transparent);
		.todo-theme-select { opacity: 1; }
	}
	.todo-theme-select.ant-select-focused { opacity: 1; }
	@media (hover: none) { .todo-theme-select { opacity: 1; } }
	@media (max-width: 767px) { .todo-theme-select { width: 92px; } }
`;
const AddMarker = styled.span`
	flex: none;
	width: 22px;
	height: 22px;
	border: 2px dashed color-mix(in srgb, ${themeVars.colors.text.secondary} 45%, transparent);
	border-radius: 50%;
	transition: border-color 140ms ease;
	${AddRow}:focus-within &, ${AddRow}[data-filled="true"] & { border-color: ${themeVars.colors.palette.primary.default}; }
`;
const AddInput = styled.input`
	flex: 1;
	min-width: 0;
	height: 100%;
	padding: 0;
	border: 0;
	outline: 0;
	color: ${themeVars.colors.text.primary};
	font: inherit;
	background: transparent;
	&::placeholder { color: ${themeVars.colors.text.secondary}; }
	&:disabled { cursor: not-allowed; }
`;
const SubmitButton = styled.button`
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 30px;
	height: 30px;
	padding: 0;
	border: 0;
	border-radius: 50%;
	color: #fff;
	background: ${themeVars.colors.palette.primary.default};
	cursor: pointer;
	transition: opacity 140ms ease, transform 140ms ease;
	&:hover:not(:disabled) { transform: translateY(-1px); }
	&:disabled { opacity: 0; pointer-events: none; }
	&:focus-visible { outline: 2px solid ${themeVars.colors.palette.primary.default}; outline-offset: 2px; }
`;
const Scroller = styled.div`
	max-height: 320px;
	margin-bottom: 8px;
	overflow-y: auto;
`;
const GroupDivider = styled.div`
	height: 1px;
	margin: 4px 8px;
	background: color-mix(in srgb, ${themeVars.colors.text.secondary} 18%, transparent);
`;
const Row = styled.div`
	display: flex;
	align-items: center;
	gap: 8px;
	min-height: 44px;
	padding: 4px 8px 4px 2px;
	border-radius: 8px;
	background: ${themeVars.colors.background.paper};
	transition: background 140ms ease, opacity 300ms ease;
	& + & { margin-top: 8px; }
	&:hover, &:focus-within {
		background: color-mix(in srgb, ${themeVars.colors.text.secondary} 7%, ${themeVars.colors.background.paper});
	}
	&[data-pinned="true"] {
		background: color-mix(in srgb, ${themeVars.colors.palette.primary.default} 8%, ${themeVars.colors.background.paper});
	}
	&[data-pinned="true"]:hover, &[data-pinned="true"]:focus-within {
		background: color-mix(in srgb, ${themeVars.colors.palette.primary.default} 13%, ${themeVars.colors.background.paper});
	}
	&[data-dragging="true"] {
		position: relative;
		z-index: 2;
		box-shadow: 0 6px 18px rgb(0 0 0 / 16%);
	}
	&[data-completing="true"] { opacity: 0.45; }
	&[data-completing="true"] button:first-of-type { opacity: 0; }
	&:hover > button:first-of-type, &:focus-within > button:first-of-type { opacity: 1; }
	@media (hover: none) { > button:first-of-type { opacity: 0.5; } }
`;
const DragHandle = styled.button`
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 28px;
	padding: 0;
	border: 0;
	color: ${themeVars.colors.text.secondary};
	background: transparent;
	opacity: 0;
	cursor: grab;
	touch-action: none;
	transition: opacity 140ms ease;
	&:active { cursor: grabbing; }
	&:disabled { cursor: default; }
	&:focus-visible { opacity: 1; outline: 2px solid ${themeVars.colors.palette.primary.default}; outline-offset: 1px; }
`;
const CompleteButton = styled.button`
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 22px;
	height: 22px;
	padding: 0;
	border: 2px solid color-mix(in srgb, ${themeVars.colors.text.secondary} 55%, transparent);
	border-radius: 50%;
	color: transparent;
	background: transparent;
	cursor: pointer;
	transition: border-color 140ms ease, background 140ms ease, color 140ms ease;
	&:hover:not(:disabled), &:focus-visible {
		border-color: ${themeVars.colors.palette.primary.default};
		color: ${themeVars.colors.palette.primary.default};
		outline: 0;
	}
	&:disabled { cursor: default; }
	[data-completing="true"] > & {
		border-color: ${themeVars.colors.palette.primary.default};
		color: #fff;
		background: ${themeVars.colors.palette.primary.default};
	}
`;
const TitleButton = styled.button`
	flex: 1;
	min-width: 0;
	padding: 0;
	border: 0;
	color: ${themeVars.colors.text.primary};
	font: inherit;
	text-align: left;
	text-overflow: ellipsis;
	white-space: nowrap;
	overflow: hidden;
	background: transparent;
	cursor: text;
	&:focus-visible { outline: 2px solid ${themeVars.colors.palette.primary.default}; outline-offset: 2px; border-radius: 4px; }
	[data-completing="true"] & { text-decoration: line-through; }
`;
const ThemeBadge = styled.span<{ $color: string }>`
	display: inline-flex;
	flex: none;
	max-width: 96px;
	align-items: center;
	gap: 5px;
	padding: 0 8px;
	overflow: hidden;
	border-radius: 999px;
	color: ${({ $color }) => $color};
	font-size: 12px;
	font-weight: 600;
	line-height: 20px;
	text-overflow: ellipsis;
	white-space: nowrap;
	background: ${({ $color }) => `color-mix(in srgb, ${$color} 12%, transparent)`};
	i { width: 6px; height: 6px; flex: none; border-radius: 50%; background: ${({ $color }) => $color}; }
`;
const Actions = styled.div`
	display: flex;
	flex: none;
	align-items: center;
	gap: 2px;
	.pin-button:not([data-active="true"]), .delete-button { opacity: 0; }
	.pin-button[data-active="true"] { opacity: 1; }
	div:hover > &, div:focus-within > & { .pin-button, .delete-button { opacity: 1; } }
	@media (hover: none) { .pin-button, .delete-button { opacity: 1; } }
`;
const IconButton = styled.button`
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 30px;
	height: 30px;
	padding: 0;
	border: 0;
	border-radius: 8px;
	color: ${themeVars.colors.text.secondary};
	background: transparent;
	cursor: pointer;
	transition: opacity 140ms ease, color 140ms ease, background 140ms ease;
	&:hover:not(:disabled) { background: color-mix(in srgb, ${themeVars.colors.text.secondary} 14%, transparent); }
	&.pin-button[data-active="true"] { color: ${themeVars.colors.palette.primary.default}; }
	&.delete-button:hover:not(:disabled) { color: #ef4444; background: color-mix(in srgb, #ef4444 12%, transparent); }
	&:disabled { cursor: default; opacity: 0.4; }
	&:focus-visible { opacity: 1; outline: 2px solid ${themeVars.colors.palette.primary.default}; outline-offset: 1px; }
`;
const EditArea = styled.div`
	display: flex;
	flex: 1;
	min-width: 0;
	align-items: center;
	gap: 6px;
	.todo-theme-select { width: 112px; flex: none; }
	@media (max-width: 767px) {
		flex-wrap: wrap;
		> input { flex: 1 1 100%; }
	}
`;
const EditInput = styled.input`
	flex: 1;
	min-width: 0;
	height: 32px;
	padding: 0 10px;
	border: 1px solid ${themeVars.colors.palette.primary.default};
	border-radius: 8px;
	outline: 0;
	color: ${themeVars.colors.text.primary};
	font: inherit;
	background: ${themeVars.colors.background.paper};
	box-shadow: 0 0 0 3px color-mix(in srgb, ${themeVars.colors.palette.primary.default} 12%, transparent);
`;
