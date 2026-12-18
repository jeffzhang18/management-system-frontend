import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Engine } from "@/api/services/searchService";
import baiduIcon from "@/assets/search-engines/baidu.svg";
import bingIcon from "@/assets/search-engines/bing.svg";
import googleIcon from "@/assets/search-engines/google.svg";
import { RangeSlider } from "@/components/liquid-glass/controls/RangeSlider";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/ui/sheet";
import { GlassPanel } from "../subscriptions/glass";
import { EngineGlassSelect } from "./engine-select";
export function useLabels() {
	const { t } = useTranslation();
	return (key: string) => t(`search.${key}`);
}

/** Visible labels live in the page; the slider's own label names it for assistive tech only. */
export function SearchSlider({
	"aria-label": label,
	...props
}: {
	min?: number;
	max?: number;
	step?: number;
	value: number;
	"aria-label": string;
	onChange: (value: number) => void;
}) {
	return (
		<div className="search-slider">
			<RangeSlider label={label} showValue={false} thumbOutline {...props} />
		</div>
	);
}
export function SearchSheet({
	title,
	description,
	children,
	close,
	footer,
}: {
	title: string;
	description?: string;
	children: React.ReactNode;
	close: () => void;
	footer?: React.ReactNode;
}) {
	const mobile = useMediaQuery({ maxWidth: 767 });
	const titleRef = useRef<HTMLHeadingElement>(null);
	const [viewport, setViewport] = useState<{ height: number; bottom: number }>();
	useEffect(() => {
		const visual = window.visualViewport;
		if (!mobile || !visual) return;
		const update = () =>
			setViewport({
				height: Math.min(visual.height * 0.9, 860),
				bottom: Math.max(0, window.innerHeight - visual.height - visual.offsetTop),
			});
		update();
		visual.addEventListener("resize", update);
		visual.addEventListener("scroll", update);
		return () => {
			visual.removeEventListener("resize", update);
			visual.removeEventListener("scroll", update);
		};
	}, [mobile]);
	return (
		<Sheet open onOpenChange={(open) => !open && close()}>
			<SheetContent
				side={mobile ? "bottom" : "right"}
				className="search-sheet"
				overlayClassName="search-sheet-overlay"
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					titleRef.current?.focus();
				}}
				aria-describedby={undefined}
				style={
					mobile && viewport
						? { height: viewport.height, maxHeight: viewport.height, bottom: viewport.bottom }
						: undefined
				}
			>
				<GlassPanel className="search-sheet-material" padding="0" radius="28px">
					<SheetHeader className="search-sheet-header">
						<SheetTitle ref={titleRef} tabIndex={-1} className="outline-none">
							{title}
						</SheetTitle>
						<SheetDescription className={description ? "search-sheet-description" : "sr-only"}>
							{description || title}
						</SheetDescription>
					</SheetHeader>
					<div className="search-sheet-body">{children}</div>
					{footer && <div className="search-footer">{footer}</div>}
				</GlassPanel>
			</SheetContent>
		</Sheet>
	);
}

export function SearchSelect<T extends string>({
	label,
	value,
	onChange,
	options,
	disabled,
	className = "",
	menuClassName = "",
}: {
	label: string;
	value: T;
	onChange: (value: T) => void;
	options: { value: T; label: string; icon?: string }[];
	disabled?: boolean;
	className?: string;
	menuClassName?: string;
}) {
	return (
		<Select value={value} onValueChange={(next) => onChange(next as T)} disabled={disabled}>
			<SelectTrigger aria-label={label} className={`search-select-trigger ${className}`}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent className={`search-select-menu ${menuClassName}`} sideOffset={6}>
				{options.map((option) => (
					<SelectItem key={option.value} value={option.value} textValue={option.label}>
						{option.icon ? (
							<span className="search-engine-option">
								<img src={option.icon} alt="" aria-hidden="true" className="search-engine-icon" />
								<span className="search-engine-name">{option.label}</span>
							</span>
						) : (
							option.label
						)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

export function EngineSelect({
	label,
	value,
	onChange,
	disabled,
	className = "w-full",
}: {
	label?: string;
	value: Engine;
	onChange: (value: Engine) => void;
	disabled?: boolean;
	className?: string;
}) {
	const l = useLabels();
	const engines = [
		{ value: "google", label: "Google", icon: googleIcon },
		{ value: "baidu", label: l("baidu"), icon: baiduIcon },
		{ value: "bing", label: "Bing", icon: bingIcon },
	] as const;
	return (
		<EngineGlassSelect
			label={label ?? l("engine")}
			value={value}
			onValueChange={(next) => onChange(next as Engine)}
			disabled={disabled}
			className={className}
			options={engines.map((engine) => ({ ...engine }))}
		/>
	);
}
export function OnlineImage({
	url,
	alt,
	className,
	onResult,
}: {
	url: string;
	alt: string;
	className?: string;
	onResult?: (success: boolean) => void;
}) {
	const [failed, setFailed] = useState(false);
	return failed ? (
		<span role="img" className={className} aria-label={alt}>
			{alt.slice(0, 1).toUpperCase()}
		</span>
	) : (
		<img
			src={url}
			alt={alt}
			className={className}
			referrerPolicy="no-referrer"
			onLoad={() => onResult?.(true)}
			onError={() => {
				setFailed(true);
				onResult?.(false);
			}}
		/>
	);
}
