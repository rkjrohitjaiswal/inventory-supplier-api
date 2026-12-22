import DashboardSummary from '../components/DashboardSummary';

export default function AdminDashboard() {
  return (
    <DashboardSummary
      title="Admin Dashboard"
      subtitle="Full system oversight: user roles, locations, purchase order approvals, and stock health."
      actions={[
        { label: 'Manage Users', to: '/users' },
        { label: 'Review Purchase Orders', to: '/purchase-orders' },
        { label: 'View Alerts', to: '/alerts' }
      ]}
    />
  );
}
