'use strict';
// Fail closed if the connection is using a privileged database login.
// SET LOCAL ROLE alone is not sufficient: session_user retains the login role.
async function assertLeastPrivilegeSession(client) {
  const result = await client.query("SELECT (session_user = 'provia_backend' AND current_user = 'provia_api') AS seguro");
  if (result.rows?.length !== 1 || result.rows[0].seguro !== true) {
    throw new Error('PROVIA_DB_ROLE_UNSAFE');
  }
}
module.exports = { assertLeastPrivilegeSession };
