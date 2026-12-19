import pg from 'pg';
const {Pool} = pg;
let pool;
function getPool(){
  const connectionString = process.env.NETLIFY_DB_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Set NETLIFY_DB_URL or DATABASE_URL in Netlify.');
  return pool ||= new Pool({connectionString,max:3, connectionTimeoutMillis:10000});
}
const q = (sql, values=[]) => getPool().query(sql,values);
const s = 'student_records_v2';
export function createDatabase(q) {
const first = async (sql, args) => (await q(sql,args)).rows[0] || null;
return {
  async findUser(identifier) {
    const isEmail = identifier.includes('@');
    return first(`SELECT u.id,u.username,u.password_hash,u.role,u.student_id FROM ${s}.users u LEFT JOIN ${s}.students st ON st.id=u.student_id WHERE ${isEmail?'lower(st.email)=lower($1)':'lower(u.username)=lower($1)'}`,[identifier]);
  },
  matchStudent: (studentNo,email) => first(`SELECT id FROM ${s}.students WHERE student_no=$1 AND lower(email)=lower($2)`,[studentNo,email]),
  async createUser(username,hash,studentId) {
    return first(`INSERT INTO ${s}.users(username,password_hash,role,student_id) VALUES($1,$2,'student',$3) RETURNING id,username,role,student_id`,[username,hash,studentId]);
  },
  async registerNewStudent(v,hash) {
    // One atomic PostgreSQL statement: if the account insert fails, the student insert is rolled back.
    return first(`WITH new_student AS (
      INSERT INTO ${s}.students(student_no,full_name,course,year_level,email)
      VALUES($1,$2,$3,$4,$5) RETURNING id
    )
    INSERT INTO ${s}.users(username,password_hash,role,student_id)
    SELECT $6,$7,'student',id FROM new_student
    RETURNING id,username,role,student_id`,[v.student_no,v.full_name,v.course,v.year_level,v.email,v.username,hash]);
  },
  async createSession(userId,tokenHash) {
    await q(`DELETE FROM ${s}.sessions WHERE expires_at <= NOW()`);
    await q(`INSERT INTO ${s}.sessions(user_id,token_hash,expires_at) VALUES($1,$2,NOW()+INTERVAL '8 hours')`,[userId,tokenHash]);
  },
  getSession: hash => first(`SELECT u.id,u.username,u.role,u.student_id FROM ${s}.sessions sess JOIN ${s}.users u ON u.id=sess.user_id WHERE sess.token_hash=$1 AND sess.expires_at>NOW()`,[hash]),
  async deleteSession(hash) {await q(`DELETE FROM ${s}.sessions WHERE token_hash=$1`,[hash]);},
  student: id => first(`SELECT * FROM ${s}.students WHERE id=$1`,[id]),
  async dashboard() {
    const [total,accounts,years,recent] = await Promise.all([
      first(`SELECT count(*)::int AS count FROM ${s}.students`),
      first(`SELECT count(*)::int AS count FROM ${s}.users WHERE role='student'`),
      q(`SELECT year_level,count(*)::int AS count FROM ${s}.students GROUP BY year_level ORDER BY year_level`),
      q(`SELECT full_name,course,student_no FROM ${s}.students ORDER BY id DESC LIMIT 5`)
    ]);
    return {total:total.count,accounts:accounts.count,years:years.rows,recent:recent.rows};
  },
  async students(search) {
    return (await q(`SELECT st.*,u.username FROM ${s}.students st LEFT JOIN ${s}.users u ON st.id=u.student_id WHERE $1='' OR st.student_no ILIKE '%'||$1||'%' OR st.full_name ILIKE '%'||$1||'%' OR st.course ILIKE '%'||$1||'%' ORDER BY st.full_name`,[search])).rows;
  },
  async saveStudent(id,v) {
    const args=[v.student_no,v.full_name,v.course,v.year_level,v.email];
    if(id) return first(`UPDATE ${s}.students SET student_no=$1,full_name=$2,course=$3,year_level=$4,email=$5 WHERE id=$6 RETURNING id`,[...args,id]);
    return first(`INSERT INTO ${s}.students(student_no,full_name,course,year_level,email) VALUES($1,$2,$3,$4,$5) RETURNING id`,args);
  },
  async deleteStudent(id){ await q(`DELETE FROM ${s}.students WHERE id=$1`,[id]); }
};
}
export const db = createDatabase(q);
export const query = q;
export async function closeDb(){if(pool) await pool.end();}
