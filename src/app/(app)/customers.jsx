import { WebOnlyScreen } from '../../components/web-only-screen';

export default function CustomersRoute() {
  return (
    <WebOnlyScreen
      title="Customers"
      eyebrow="MANAGE"
      description="View customer profiles, mobile numbers, and order history."
      webPath="/customers"
    />
  );
}
