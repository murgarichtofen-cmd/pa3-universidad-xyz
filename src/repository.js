// Los identificadores SQL proceden exclusivamente de la configuración interna.
function createRepository(db, table, fields) {
  const columns = ['id', ...fields].join(', ');
  const placeholders = fields.map((_, index) => '$' + (index + 1)).join(', ');
  const assignments = fields.map((field, index) => field + ' = $' + (index + 1)).join(', ');
  const values = (record) => fields.map((field) => record[field]);

  return {
    async list() {
      const result = await db.query(`SELECT ${columns} FROM ${table} ORDER BY id`);
      return result.rows;
    },
    async listPage(afterId, limit) {
      const result = await db.query(
        `SELECT ${columns} FROM ${table} WHERE id > $1 ORDER BY id LIMIT $2`,
        [afterId, limit + 1],
      );
      return result.rows;
    },
    async find(id) {
      const result = await db.query(`SELECT ${columns} FROM ${table} WHERE id = $1`, [id]);
      return result.rows[0];
    },
    async create(record) {
      const result = await db.query(
        `INSERT INTO ${table} (${fields.join(', ')}) VALUES (${placeholders}) RETURNING ${columns}`,
        values(record),
      );
      return result.rows[0];
    },
    async update(id, record) {
      const result = await db.query(
        `UPDATE ${table} SET ${assignments} WHERE id = $${fields.length + 1} RETURNING ${columns}`,
        [...values(record), id],
      );
      return result.rows[0];
    },
    async remove(id) {
      const result = await db.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
      return result.rowCount > 0;
    },
  };
}

module.exports = { createRepository };
