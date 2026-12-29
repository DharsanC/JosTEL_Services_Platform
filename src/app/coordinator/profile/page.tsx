import { redirect } from 'next/navigation';

export default function CoordinatorProfileRedirectPage() {
  redirect('/coordinator/settings');
}
