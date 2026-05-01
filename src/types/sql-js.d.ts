declare module "sql.js" {
  function initSqlJs(config?: { locateFile?: (file: string) => string }): Promise<unknown>;
  export default initSqlJs;
}
