import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createDatabase} from '../src/db.mjs';
import {createHandler} from '../src/app.mjs';
import {hashPassword} from '../src/security.mjs';
test('PostgreSQL schema, queries, persistent session, registration, both login identifiers and admin CRUD',async()=>{
  const pg=new PGlite();
  try{
    await pg.exec(await readFile(new URL('../src/schema.sql',import.meta.url),'utf8'));
    await pg.exec(await readFile(new URL('../src/schema.sql',import.meta.url),'utf8'));
    const db=createDatabase((sql,args=[])=>pg.query(sql,args));
    const url='https://demo.example';
    const call=createHandler(db);
    const post=(path,data,cookie='')=>call(new Request(url+path,{method:'POST',headers:{origin:url,'Content-Type':'application/x-www-form-urlencoded',cookie},body:new URLSearchParams(data)}));
    const get=(path,cookie='')=>call(new Request(url+path,{headers:{cookie}}));
    const cookie=r=>r.headers.get('set-cookie').split(';')[0];
    await pg.query("INSERT INTO student_records_v2.users(username,password_hash,role) VALUES ('admin',$1,'admin')",[await hashPassword('TestAdmin123!')]);
    let response=await post('/login',{identifier:'admin',password:'TestAdmin123!'});assert.equal(response.status,303);
    const admin=cookie(response);
    response=await post('/student-form',{student_no:'2026-0001',full_name:'Maria Santos',course:'BSIT',year_level:'2',email:'maria@example.com'},admin);
    assert.equal(response.status,303);
    response=await get('/students',admin);assert.match(await response.text(),/Maria Santos/);
    const signup={student_no:'2026-0001',full_name:'Maria Santos',course:'BSIT',year_level:'2',email:'maria@example.com',username:'maria',password:'Example123!',confirm:'Example123!'};
    response=await post('/register',signup);assert.equal(response.status,303);
    let session=cookie(response);
    response=await get('/dashboard',session);assert.match(await response.text(),/Maria Santos/);
    await post('/logout',{},session);
    assert.equal((await get('/dashboard',session)).headers.get('location'),'/login');
    for(const identifier of ['MARIA','Maria@Example.Com']){
      response=await post('/login',{identifier,password:signup.password});
      assert.equal(response.status,303);session=cookie(response);
      assert.equal((await get('/dashboard',session)).status,200);
      assert.equal((await get('/students',session)).status,403);
    }
    response=await get('/dashboard',admin);assert.equal(response.status,200);assert.match(await response.text(),/Students on record/);
    const student=(await db.students('Maria'))[0];assert.ok(student.id);
    await post('/student-form',{id:String(student.id),student_no:student.student_no,full_name:'Maria Updated',course:'BSIT',year_level:'3',email:student.email},admin);
    response=await get('/dashboard',session);assert.match(await response.text(),/Maria Updated/);
    // Direct signup with a brand-new student number and email.
    const fresh={...signup,student_no:'2026-0002',full_name:'Juan Reyes',email:'juan@example.com',username:'juan'};
    response=await post('/register',fresh);assert.equal(response.status,303);
    let newSession=cookie(response);
    response=await get('/dashboard',newSession);assert.match(await response.text(),/Juan Reyes/);
    assert.equal((await db.students('Juan')).length,1);
    await post('/logout',{},newSession);
    for(const identifier of ['juan','juan@example.com']){
      response=await post('/login',{identifier,password:fresh.password});assert.equal(response.status,303);
      newSession=cookie(response);assert.equal((await get('/dashboard',newSession)).status,200);
      await post('/logout',{},newSession);
    }
    assert.equal((await post('/register',fresh)).status,409);
    assert.equal((await post('/register',{...fresh,student_no:'2026-0003',email:'unique@example.com'})).status,409);
    assert.equal((await db.students('2026-0003')).length,0); // atomic rollback
    assert.equal((await post('/register',{...fresh,student_no:'2026-0004',username:'another'})).status,409);
    assert.equal((await post('/register',{...fresh,student_no:'2026-0002',email:'another@example.com',username:'another'})).status,409);
    await post('/delete',{id:String(student.id)},admin);
    assert.equal((await get('/dashboard',session)).headers.get('location'),'/login');
  }finally{await pg.close();}
});
