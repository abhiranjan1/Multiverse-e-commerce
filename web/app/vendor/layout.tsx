import Sidebar from "../../components/Sidebar";
import { Icons } from "../../components/SidebarIcons";

const VENDOR_ITEMS = [
  { href: "/vendor", label: "Dashboard", icon: Icons.dashboard },
  { href: "/vendor/products", label: "Products", icon: Icons.box },
  { href: "/vendor/orders", label: "Orders", icon: Icons.clipboard },
  { href: "/vendor/payouts", label: "Payouts", icon: Icons.wallet },
  { href: "/vendor/subscription", label: "Subscription", icon: Icons.star },
  { href: "/vendor/team", label: "Team", icon: Icons.users },
];

export default function VendorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dashboard-shell">
      <Sidebar title="Vendor Portal" items={VENDOR_ITEMS} />
      <div className="dashboard-content">{children}</div>
    </div>
  );
}
