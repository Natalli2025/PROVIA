'use strict';

const ROLE_GUARD_SQL = `
  SELECT COALESCE((
    session_user = 'provia_backend'
    AND current_user = 'provia_api'
    AND backend.rolcanlogin
    AND NOT backend.rolsuper
    AND NOT backend.rolbypassrls
    AND NOT backend.rolcreaterole
    AND NOT backend.rolcreatedb
    AND NOT backend.rolreplication
    AND NOT backend.rolinherit
    AND NOT api.rolcanlogin
    AND NOT api.rolsuper
    AND NOT api.rolbypassrls
    AND NOT api.rolcreaterole
    AND NOT api.rolcreatedb
    AND NOT api.rolreplication
  ), false) AS seguro
  FROM pg_catalog.pg_roles AS backend
  CROSS JOIN pg_catalog.pg_roles AS api
  WHERE backend.rolname = session_user
    AND api.rolname = current_user
`;

async function assertLeastPrivilegeSession(client) {
  const result = await client.query(ROLE_GUARD_SQL);

  if (
    result.rows?.length !== 1 ||
    result.rows[0].seguro !== true
  ) {
    throw new Error('PROVIA_DB_ROLE_UNSAFE');
  }
}

module.exports = {
  assertLeastPrivilegeSession,
  ROLE_GUARD_SQL
};
