import DashboardSummary from '../components/DashboardSummary';

export default function ManagerDashboard() {
  return (
    <DashboardSummary
      title="Manager Dashboard"
      subtitle="Manage products, suppliers, inventory levels, and purchase order fulfillment."
      actions={[
        { label: 'Manage Inventory', to: '/inventory' },
        { label: 'Purchase Orders', to: '/purchase-orders' },
        { label: 'Low-Stock Alerts', to: '/alerts' }
      ]}
    />
  );
}
