import DashboardSummary from '../components/DashboardSummary';

export default function StaffDashboard() {
  return (
    <DashboardSummary
      title="Staff Dashboard"
      subtitle="Read-only operational view of stock levels, purchase orders, and low-stock alerts."
      actions={[
        { label: 'View Inventory', to: '/inventory' },
        { label: 'View Alerts', to: '/alerts' }
      ]}
    />
  );
}
