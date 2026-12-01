import { describe, expect, it } from "vitest";
import type { WorkRecordTodoDetail } from "@/api/services/workRecordService";
import { getTodoIds, moveTodoWithinGroup, removeTodo, replaceTodo, sortTodos, splitTodos } from "./todo-utils";

const todo = (id: number, sortNo: number, isPinned = false): WorkRecordTodoDetail => ({
	id,
	title: `todo-${id}`,
	themeId: null,
	theme: null,
	isPinned,
	sortNo,
	createdAt: "2026-12-01T00:00:00Z",
	updatedAt: "2026-12-01T00:00:00Z",
});

describe("todo-utils", () => {
	it("sorts pinned first, then by sortNo, then by id", () => {
		const sorted = sortTodos([todo(3, 2), todo(1, 5, true), todo(2, 2), todo(4, 1, true)]);
		expect(getTodoIds(sorted)).toEqual([4, 1, 2, 3]);
	});

	it("splits todos into pinned and unpinned groups", () => {
		const { pinned, unpinned } = splitTodos([todo(1, 1), todo(2, 2, true), todo(3, 3)]);
		expect(getTodoIds(pinned)).toEqual([2]);
		expect(getTodoIds(unpinned)).toEqual([1, 3]);
	});

	it("moves an item within its group and renumbers sortNo", () => {
		const result = moveTodoWithinGroup([todo(1, 0), todo(2, 1), todo(3, 2)], 3, 1);
		expect(result).not.toBeNull();
		expect(getTodoIds(result ?? [])).toEqual([3, 1, 2]);
		expect((result ?? []).map((item) => item.sortNo)).toEqual([0, 1, 2]);
	});

	it("moves within the pinned group without touching unpinned order", () => {
		const result = moveTodoWithinGroup([todo(1, 0, true), todo(2, 1, true), todo(3, 2)], 2, 1);
		expect(getTodoIds(result ?? [])).toEqual([2, 1, 3]);
	});

	it("rejects moves across the pinned boundary", () => {
		expect(moveTodoWithinGroup([todo(1, 0, true), todo(2, 1)], 2, 1)).toBeNull();
	});

	it("rejects moves onto itself or unknown ids", () => {
		const todos = [todo(1, 0), todo(2, 1)];
		expect(moveTodoWithinGroup(todos, 1, 1)).toBeNull();
		expect(moveTodoWithinGroup(todos, 1, 99)).toBeNull();
		expect(moveTodoWithinGroup(todos, 99, 1)).toBeNull();
	});

	it("does not mutate the input when moving", () => {
		const todos = [todo(1, 0), todo(2, 1)];
		moveTodoWithinGroup(todos, 2, 1);
		expect(getTodoIds(todos)).toEqual([1, 2]);
		expect(todos.map((item) => item.sortNo)).toEqual([0, 1]);
	});

	it("removes and replaces todos", () => {
		const todos = [todo(1, 0), todo(2, 1)];
		expect(getTodoIds(removeTodo(todos, 1))).toEqual([2]);
		const replaced = replaceTodo(todos, { ...todo(2, 1), isPinned: true });
		expect(getTodoIds(replaced)).toEqual([2, 1]);
	});
});
