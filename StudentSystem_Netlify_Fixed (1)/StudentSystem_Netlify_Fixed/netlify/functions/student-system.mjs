import { createHandler } from '../../src/app.mjs';
import { db } from '../../src/db.mjs';
export default createHandler(db);
export const config = {path:['/','/login','/register','/dashboard','/logout','/students','/student-form','/delete','/index.php','/login.php','/register.php','/dashboard.php','/logout.php','/students.php','/student_form.php','/delete.php']};
