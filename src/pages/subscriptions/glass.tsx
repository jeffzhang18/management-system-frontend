import type { CSSProperties } from "react";
import { GlassButton, type GlassButtonProps } from "@/components/liquid-glass/glass-button";
import { GlassCard, type GlassCardProps } from "@/components/liquid-glass/glass-card";

type GlassPanelProps = GlassCardProps & { radius?: string; padding?: string };

/** Keep library-specific material settings at the page boundary. */
export function GlassPanel({
	radius = "var(--radius)",
	padding = "1rem",
	className = "",
	style,
	...props
}: GlassPanelProps) {
	const look: CSSProperties = { borderRadius: radius, padding, ...style };
	return (
		<GlassCard
			material="tinted"
			className={`glass-panel rounded-none bg-[var(--glass-panel-bg,var(--card))] ${className}`}
			style={look}
			{...props}
		/>
	);
}

export function GlassAction({ className = "", variant: _variant, ...props }: GlassButtonProps & { variant?: string }) {
	return (
		<GlassButton
			material="tinted"
			size="md"
			className={`glass-action bg-[var(--primary)] text-[var(--primary-foreground,#fff)] ${className}`}
			{...props}
		/>
	);
}
