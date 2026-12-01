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
import { Card, Checkbox, Empty, Input, message, Popconfirm, Select, Spin, Tag, Typography } from "antd";
import dayjs from "dayjs";
import { Check, GripVertical, Pencil, Pin, Plus, Trash2, X } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { WorkRecordTodoDetail } from "@/api/services/workRecordService";
import workRecordService from "@/api/services/workRecordService";
import { themeVars } from "@/theme/theme.css";
import { Button } from "@/ui/button";
import { resolveThemeIdByThemeValue } from "./api-adapter";
import { getTodoIds, moveTodoWithinGroup, removeTodo, replaceTodo, sortTodos, splitTodos } from "./todo-utils";
import { getRecordThemeLabel, type RecordThemeOption } from "./types";

const MAX_OPEN_TODOS = 100;

interface Props {
	themes: RecordThemeOption[];
	onCompleted: () => Promise<void> | void;
}

interface RowProps {
	todo: WorkRecordTodoDetail;
	themes: RecordThemeOption[];
	busy: boolean;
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
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: todo.id });
	const style: CSSProperties = { transform: CSS.Transform.toString(transform), transition };
	const themeOption = themes.find((theme) => theme.value === String(todo.themeId));
	const themeLabel = themeOption ? getRecordThemeLabel(themeOption, t) : todo.theme?.themeName;
	const themeColor = themeOption?.color ?? todo.theme?.color;

	const themeSelect = (
		<Select
			allowClear
			size="small"
			className="todo-theme-select"
			value={editTheme}
			placeholder={t("sys.record.todo.themePlaceholder")}
			onChange={(value) => onEditThemeChange(value)}
			options={themes.map((theme) => ({ value: theme.value, label: getRecordThemeLabel(theme, t) }))}
		/>
	);

	return (
		<Row ref={setNodeRef} style={style} data-dragging={isDragging || undefined} data-pinned={todo.isPinned || undefined}>
			<DragHandle
				type="button"
				aria-label={t("sys.record.todo.drag")}
				disabled={editing}
				{...attributes}
				{...listeners}
			>
				<GripVertical size={16} />
			</DragHandle>
			<Checkbox
				checked={false}
				disabled={busy || editing}
				aria-label={t("sys.record.todo.complete")}
				title={t("sys.record.todo.complete")}
				onChange={() => onComplete(todo)}
			/>
			{editing ? (
				<EditArea>
					<Input
						autoFocus
						size="small"
						maxLength={200}
						value={editTitle}
						onChange={(event) => onEditTitleChange(event.target.value)}
						onKeyDown={(event) => {
							if (isPlainEnter(event)) onSaveEdit(todo);
							if (event.key === "Escape") onCancelEdit();
						}}
					/>
					{themeSelect}
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-8"
						disabled={busy}
						onClick={() => onSaveEdit(todo)}
						aria-label={t("sys.record.todo.save")}
					>
						<Check />
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-8"
						onClick={onCancelEdit}
						aria-label={t("sys.record.todo.cancel")}
					>
						<X />
					</Button>
				</EditArea>
			) : (
				<>
					<TitleArea>
						{themeLabel && <Tag color={themeColor}>{themeLabel}</Tag>}
						<Typography.Text ellipsis={{ tooltip: todo.title }}>{todo.title}</Typography.Text>
					</TitleArea>
					<Actions>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className={todo.isPinned ? "size-8 text-primary" : "size-8 text-muted-foreground"}
							disabled={busy}
							onClick={() => onTogglePin(todo)}
							aria-pressed={todo.isPinned}
							aria-label={todo.isPinned ? t("sys.record.todo.unpin") : t("sys.record.todo.pin")}
							title={todo.isPinned ? t("sys.record.todo.unpin") : t("sys.record.todo.pin")}
						>
							<Pin className={todo.isPinned ? "fill-current" : undefined} />
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className="size-8 text-muted-foreground"
							disabled={busy}
							onClick={() => onStartEdit(todo)}
							aria-label={t("sys.record.todo.edit")}
							title={t("sys.record.todo.edit")}
						>
							<Pencil />
						</Button>
						<Popconfirm
							title={t("sys.record.todo.deleteConfirm")}
							placement="topRight"
							autoAdjustOverflow
							onConfirm={() => onDelete(todo)}
						>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="size-8 text-destructive hover:text-destructive"
								disabled={busy}
								aria-label={t("sys.record.todo.delete")}
								title={t("sys.record.todo.delete")}
							>
								<Trash2 />
							</Button>
						</Popconfirm>
					</Actions>
				</>
			)}
		</Row>
	);
}

export function TodoPanel({ themes, onCompleted }: Props) {
	const { t } = useTranslation();
	const [todos, setTodos] = useState<WorkRecordTodoDetail[]>([]);
	const [loading, setLoading] = useState(true);
	const [newTitle, setNewTitle] = useState("");
	const [newTheme, setNewTheme] = useState<string>();
	const [adding, setAdding] = useState(false);
	const [editingId, setEditingId] = useState<number | null>(null);
	const [editTitle, setEditTitle] = useState("");
	const [editTheme, setEditTheme] = useState<string>();
	const [busyIds, setBusyIds] = useState<number[]>([]);
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
		useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
	);
	const { pinned, unpinned } = useMemo(() => splitTodos(todos), [todos]);
	const limitReached = todos.length >= MAX_OPEN_TODOS;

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
			try {
				await workRecordService.completeTodo(todo.id, { recordDate });
			} catch {
				return;
			}
			setTodos((previous) => removeTodo(previous, todo.id));
			message.success(t("sys.record.todo.completed", { date: recordDate }));
			try {
				await onCompleted();
			} catch {
				// handled by interceptor
			}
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
			title={
				<PanelTitle>
					<span>{t("sys.record.todo.title")}</span>
					<Typography.Text type="secondary">{t("sys.record.todo.count", { count: todos.length })}</Typography.Text>
				</PanelTitle>
			}
			styles={{ body: { padding: "12px 16px" } }}
		>
			<AddRow>
				<Input
					maxLength={200}
					value={newTitle}
					disabled={limitReached}
					placeholder={limitReached ? t("sys.record.todo.limitReached") : t("sys.record.todo.placeholder")}
					onChange={(event) => setNewTitle(event.target.value)}
					onKeyDown={(event) => {
						if (isPlainEnter(event)) void handleAdd();
					}}
				/>
				<Select
					allowClear
					className="todo-theme-select"
					value={newTheme}
					placeholder={t("sys.record.todo.themePlaceholder")}
					onChange={(value) => setNewTheme(value)}
					options={themes.map((theme) => ({ value: theme.value, label: getRecordThemeLabel(theme, t) }))}
				/>
				<Button type="button" disabled={!newTitle.trim() || adding || limitReached} onClick={() => void handleAdd()}>
					<Plus />
					{t("sys.record.todo.add")}
				</Button>
			</AddRow>
			<Scroller>
				<Spin spinning={loading}>
					{todos.length === 0 && !loading ? (
						<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("sys.record.todo.empty")} />
					) : (
						<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => void handleDragEnd(event)}>
							{renderRows(pinned)}
							{renderRows(unpinned)}
						</DndContext>
					)}
				</Spin>
			</Scroller>
		</PanelCard>
	);
}

export default TodoPanel;

const PanelCard = styled(Card)`
	.ant-card-head { min-height: 48px; }
`;
const PanelTitle = styled.div`
	display: flex;
	align-items: baseline;
	gap: 10px;
	.ant-typography { font-size: 13px; font-weight: 400; }
`;
const AddRow = styled.div`
	display: flex;
	align-items: center;
	gap: 8px;
	margin-bottom: 8px;
	> .ant-input { flex: 1; min-width: 0; }
	.todo-theme-select { width: 150px; flex: none; }
	@media (max-width: 767px) {
		flex-wrap: wrap;
		> .ant-input { flex: 1 1 100%; }
		.todo-theme-select { flex: 1; width: auto; }
	}
`;
const Scroller = styled.div`
	max-height: 280px;
	min-height: 56px;
	overflow-y: auto;
`;
const Row = styled.div`
	display: flex;
	align-items: center;
	gap: 8px;
	min-height: 44px;
	padding: 4px 6px;
	border-bottom: 1px solid color-mix(in srgb, ${themeVars.colors.text.secondary} 14%, transparent);
	border-radius: 6px;
	background: ${themeVars.colors.background.paper};
	&[data-pinned="true"] {
		background: color-mix(in srgb, ${themeVars.colors.palette.primary.default} 7%, ${themeVars.colors.background.paper});
	}
	&[data-dragging="true"] {
		position: relative;
		z-index: 2;
		box-shadow: 0 4px 14px rgb(0 0 0 / 14%);
	}
`;
const DragHandle = styled.button`
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: 22px;
	height: 28px;
	padding: 0;
	border: 0;
	color: ${themeVars.colors.text.secondary};
	background: transparent;
	cursor: grab;
	touch-action: none;
	&:active { cursor: grabbing; }
	&:disabled { cursor: not-allowed; opacity: 0.4; }
	&:focus-visible { outline: 2px solid ${themeVars.colors.palette.primary.default}; outline-offset: 1px; }
`;
const TitleArea = styled.div`
	display: flex;
	flex: 1;
	min-width: 0;
	align-items: center;
	gap: 6px;
	.ant-tag { flex: none; margin-inline-end: 0; }
	.ant-typography { min-width: 0; }
`;
const EditArea = styled.div`
	display: flex;
	flex: 1;
	min-width: 0;
	align-items: center;
	gap: 6px;
	> .ant-input { flex: 1; min-width: 0; }
	.todo-theme-select { width: 120px; flex: none; }
	@media (max-width: 767px) {
		flex-wrap: wrap;
		> .ant-input { flex: 1 1 100%; }
	}
`;
const Actions = styled.div`
	display: flex;
	flex: none;
	align-items: center;
`;
