import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../src/app.mjs';
import { hashPassword,verifyPassword } from '../src/security.mjs';
const base='https://student.example';
const post=(path,values,cookie='',origin=base)=>new Request(base+path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',origin,...(cookie?{cookie}:{})},body:new URLSearchParams(values)});
const get=(path,cookie='')=>new Request(base+path,{headers:cookie?{cookie}:{}});
const cookie=r=>r.headers.get('Set-Cookie')?.split(';')[0];
function fixture(){
  const students=[{id:1,student_no:'2026-0001',email:'maria@example.com',full_name:'Maria Santos',course:'BSIT',year_level:2}];
  const users=[],sessions=new Map();
  const db={
    matchStudent:async(no,email)=>students.find(s=>s.student_no===no&&s.email===email),
    createUser:async(username,hash,id)=>{
      if(users.some(u=>u.username.toLowerCase()===username.toLowerCase()||u.student_id===id))throw Object.assign(new Error('duplicate'),{code:'23505'});
      const user={id:users.length+1,username,password_hash:hash,student_id:id,role:'student'};users.push(user);return user;
    },
    registerNewStudent:async(v,hash)=>{
      if(students.some(s=>s.student_no===v.student_no||s.email.toLowerCase()===v.email.toLowerCase())||users.some(u=>u.username.toLowerCase()===v.username.toLowerCase()))throw Object.assign(new Error('duplicate'),{code:'23505'});
      const record={...v,id:students.length+1};students.push(record);
      return db.createUser(v.username,hash,record.id);
    },
    findUser:async id=>users.find(u=>u.username.toLowerCase()===id.toLowerCase()||students.find(s=>s.id===u.student_id)?.email.toLowerCase()===id.toLowerCase()),
    createSession:async(id,hash)=>sessions.set(hash,id),
    getSession:async hash=>{const id=sessions.get(hash);return users.find(u=>u.id===id);},
    deleteSession:async hash=>sessions.delete(hash),
    student:async id=>students.find(s=>s.id===id),
    dashboard:async()=>({total:1,accounts:1,years:[{year_level:2,count:1}],recent:students}),
    students:async()=>students
  };
  return {handler:createHandler(db),users,sessions};
}
const signup={student_no:'2026-0001',full_name:'Maria Santos',course:'BSIT',year_level:'2',email:' Maria@EXAMPLE.com ',username:'maria',password:'ExamplePass123!',confirm:'ExamplePass123!'};
test('registration, dashboard, logout, login by username and email',async()=>{
  const {handler,users,sessions}=fixture();
  let r=await handler(post('/register',signup));
  assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/dashboard');
  assert.ok(r.headers.get('Set-Cookie').includes('HttpOnly'));assert.ok(r.headers.get('Set-Cookie').includes('Secure'));
  assert.notEqual(users[0].password_hash,signup.password); assert.equal(await verifyPassword(signup.password,users[0].password_hash),true);
  let c=cookie(r);
  r=await handler(get('/dashboard',c));assert.equal(r.status,200);assert.match(await r.text(),/Maria Santos/);
  r=await handler(get('/students',c));assert.equal(r.status,403);
  r=await handler(post('/logout',{},c));assert.equal(r.status,303);assert.equal(sessions.size,0);
  r=await handler(get('/dashboard',c));assert.equal(r.headers.get('Location'),'/login');
  r=await handler(post('/login',{identifier:'maria',password:signup.password}));assert.equal(r.status,303);
  c=cookie(r);r=await handler(get('/dashboard',c));assert.equal(r.status,200);
  r=await handler(post('/logout',{},c));assert.equal(r.status,303);
  r=await handler(post('/login',{identifier:' MARIA@example.com ',password:signup.password}));assert.equal(r.status,303);
  c=cookie(r);r=await handler(get('/dashboard',c));assert.equal(r.status,200);
});
test('invalid password, conflicting student details, duplicate registration, cross-site POST, unauthenticated dashboard',async()=>{
  const {handler}=fixture();
  assert.equal((await handler(get('/dashboard'))).headers.get('Location'),'/login');
  assert.equal((await handler(post('/register',{...signup,email:'wrong@example.com'}))).status,409);
  assert.equal((await handler(post('/register',signup))).status,303);
  assert.equal((await handler(post('/register',signup))).status,409);
  assert.equal((await handler(post('/login',{identifier:'maria',password:'wrong-password'}))).status,401);
  assert.equal((await handler(post('/login',{identifier:'maria',password:signup.password},'','https://bad.example'))).status,403);
});
test('administrator login and access',async()=>{
  const {handler,users}=fixture();
  users.push({id:1,username:'admin',password_hash:await hashPassword('AdminDemo123!'),role:'admin',student_id:null});
  let r=await handler(post('/login',{identifier:'admin',password:'AdminDemo123!'}));assert.equal(r.status,303);
  const c=cookie(r);r=await handler(get('/dashboard',c));assert.equal(r.status,200);assert.match(await r.text(),/Students on record/);
  r=await handler(get('/students',c));assert.equal(r.status,200);assert.match(await r.text(),/Maria Santos/);
});

test('new student registers without admin adding a record first',async()=>{
  const {handler}=fixture();
  const fresh={...signup,student_no:'2026-0002',full_name:'Juan Reyes',email:'juan@example.com',username:'juan'};
  let r=await handler(post('/register',fresh));assert.equal(r.status,303);
  const c=cookie(r);r=await handler(get('/dashboard',c));assert.match(await r.text(),/Juan Reyes/);
  r=await handler(post('/logout',{},c));assert.equal(r.status,303);
  r=await handler(post('/login',{identifier:'juan@example.com',password:fresh.password}));assert.equal(r.status,303);
});
