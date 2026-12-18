import { CloudSun, CreditCard, NotebookPen, Search } from "lucide-react";
import { startTransition } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { useMediaQuery } from "@/hooks/use-media-query";
import "./mobile-bottom-nav.css";
import { mobileNavIndex, mobileNavRoutes } from "./mobile-nav-routes";

const icons = [Search, CloudSun, NotebookPen, CreditCard];

export function MobileBottomNav() {
	const { t } = useTranslation();
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const mobile = useMediaQuery({ maxWidth: 767 });
	const activeIndex = mobileNavIndex(pathname);
	if (!mobile || activeIndex < 0) return null;

	return (
		<div className="dashboard-mobile-nav">
			<GlassTabs
				aria-label={t("sys.nav.mobileNavigation")}
				size="lg"
				className="dashboard-mobile-tabs"
				value={mobileNavRoutes[activeIndex].path}
				onValueChange={(path) => {
					if (path === mobileNavRoutes[activeIndex].path) return;
					startTransition(() => navigate(path));
				}}
				options={mobileNavRoutes.map((item, index) => {
					const Icon = icons[index];
					return { value: item.path, label: t(`sys.nav.${item.label}`), icon: <Icon aria-hidden="true" /> };
				})}
			/>
		</div>
	);
}
