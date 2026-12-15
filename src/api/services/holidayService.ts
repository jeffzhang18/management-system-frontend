import apiClient from "../apiClient";

export interface HolidayCalendarItem {
	name: string;
	date: string;
	isOffDay: boolean;
}

enum HolidayApi {
	Calendar = "/holidays/calendar",
}

const getHolidayCalendar = (startDate: string, endDate: string) => {
	const params = new URLSearchParams({ startDate, endDate });
	return apiClient.get<HolidayCalendarItem[]>({ url: `${HolidayApi.Calendar}?${params.toString()}` });
};

export default {
	getHolidayCalendar,
};
