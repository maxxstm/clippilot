-- Trigger-Funktion darf nicht per /rest/v1/rpc aufrufbar sein (Security Advisor 0028/0029).
revoke execute on function public.handle_new_user() from public, anon, authenticated;
