import Sidebar from "../../components/Sidebar";
import { Icons } from "../../components/SidebarIcons";

const ADMIN_ITEMS = [
  { href: "/admin", label: "Dashboard", icon: Icons.dashboard },
  { href: "/admin/vendors", label: "Vendor approvals", icon: Icons.store },
  { href: "/admin/categories", label: "Categories", icon: Icons.box },
  { href: "/admin/subscriptions", label: "Clients & subscriptions", icon: Icons.clipboard },
  { href: "/admin/payouts", label: "Payouts", icon: Icons.wallet },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dashboard-shell">
      <Sidebar title="Admin Portal" items={ADMIN_ITEMS} />
      <div className="dashboard-content">{children}</div>
    </div>
  );
}
