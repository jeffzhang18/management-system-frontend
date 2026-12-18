import {
	Select,
	SelectContent,
	SelectItem,
	SelectItemIcon,
	SelectItemText,
	SelectList,
	SelectTrigger,
	SelectValue,
	SelectValueIcon,
} from "@ui-sdk/react/select";
import type { CSSProperties, ReactNode } from "react";
import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from "@/components/liquid-glass/glass-popup";

export type EngineOption = { value: string; label: string; icon: string };

export function EngineGlassSelect({
	label,
	options,
	value,
	onValueChange,
	disabled,
	className = "",
}: {
	label: ReactNode;
	options: EngineOption[];
	value: string;
	onValueChange: (value: string) => void;
	disabled?: boolean;
	className?: string;
}) {
	const popup = useGlassPopup({ matchWidth: false, tempo: "quick" });
	return (
		<Select value={value} onValueChange={(next: unknown) => next && onValueChange(next as string)} disabled={disabled}>
			<span className="sr-only">{label}</span>
			<SelectTrigger
				data-glass-host=""
				aria-label={typeof label === "string" ? label : undefined}
				className={`flex h-12 cursor-pointer items-center justify-between gap-2 rounded-full border border-black/10 bg-white/60 px-4 text-[15px] font-medium text-neutral-900 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/10 dark:text-white max-md:justify-center max-md:px-3 ${className}`}
			>
				<GlassPopupAnchor popup={popup} />
				<SelectValueIcon className="flex size-[18px] shrink-0 items-center [&_img]:size-[18px]" />
				<SelectValue className="min-w-0 flex-1 truncate text-left max-md:sr-only" />
				<svg
					aria-hidden
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="2"
					strokeLinecap="round"
					strokeLinejoin="round"
					className="size-4 shrink-0 opacity-60 max-md:hidden"
				>
					<path d="m6 9 6 6 6-6" />
				</svg>
			</SelectTrigger>
			<SelectContent
				data-glass-popup=""
				data-glass-skip=""
				sideOffset={12}
				className="rounded-3xl p-1.5 text-[15px] text-neutral-900 outline-none data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900"
			>
				<GlassPopupSurface popup={popup} />
				<SelectList className="max-h-72 overflow-y-auto rounded-[18px] outline-none">
					{options.map((option, index) => (
						<SelectItem
							key={option.value}
							value={option.value}
							aria-label={option.label}
							style={{ "--glass-i": index } as CSSProperties}
							className="relative flex h-10 cursor-pointer items-center gap-2 rounded-2xl px-3.5 font-medium outline-none select-none data-[highlighted]:bg-black/8 data-[selected]:font-semibold dark:data-[highlighted]:bg-white/12 max-md:justify-center max-md:px-3"
						>
							<SelectItemIcon className="flex size-[18px] shrink-0 items-center">
								<img src={option.icon} alt="" aria-hidden="true" className="size-[18px] object-contain" />
							</SelectItemIcon>
							<SelectItemText className="max-md:sr-only">{option.label}</SelectItemText>
						</SelectItem>
					))}
				</SelectList>
			</SelectContent>
		</Select>
	);
}
