import { Redirect } from 'expo-router';

/** Alte Adresse des Bereichs „Posten“ (D-078), steht noch in schon verschickten Erinnerungen. */
export default function PublishRedirect() {
  return <Redirect href="/insights" />;
}
