export function requestActionPassword(action) {
  const password = window.prompt(`Enter admin password to ${action}:`);
  if (password === null) return null;
  if (password !== 'maha') {
    window.alert('Incorrect password.');
    return null;
  }
  return password;
}
