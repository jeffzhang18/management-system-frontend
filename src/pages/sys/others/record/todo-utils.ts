import type { WorkRecordTodoDetail } from "@/api/services/workRecordService";

export const compareTodos = (a: WorkRecordTodoDetail, b: WorkRecordTodoDetail) => {
	if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
	return a.sortNo - b.sortNo || a.id - b.id;
};

export const sortTodos = (todos: WorkRecordTodoDetail[]) => [...todos].sort(compareTodos);

export const splitTodos = (todos: WorkRecordTodoDetail[]) => {
	const sorted = sortTodos(todos);
	return {
		pinned: sorted.filter((todo) => todo.isPinned),
		unpinned: sorted.filter((todo) => !todo.isPinned),
	};
};

/**
 * Moves `activeId` to the position of `overId`. Returns null when the move is not allowed
 * (unknown ids, same item, or crossing between the pinned and unpinned groups).
 */
export const moveTodoWithinGroup = (
	todos: WorkRecordTodoDetail[],
	activeId: number,
	overId: number,
): WorkRecordTodoDetail[] | null => {
	if (activeId === overId) return null;
	const sorted = sortTodos(todos);
	const from = sorted.findIndex((todo) => todo.id === activeId);
	const to = sorted.findIndex((todo) => todo.id === overId);
	if (from < 0 || to < 0) return null;
	if (sorted[from].isPinned !== sorted[to].isPinned) return null;

	const next = [...sorted];
	const [moved] = next.splice(from, 1);
	next.splice(to, 0, moved);
	return next.map((todo, index) => ({ ...todo, sortNo: index }));
};

export const getTodoIds = (todos: WorkRecordTodoDetail[]) => todos.map((todo) => todo.id);

export const removeTodo = (todos: WorkRecordTodoDetail[], id: number) => todos.filter((todo) => todo.id !== id);

export const replaceTodo = (todos: WorkRecordTodoDetail[], updated: WorkRecordTodoDetail) =>
	sortTodos(todos.map((todo) => (todo.id === updated.id ? updated : todo)));
