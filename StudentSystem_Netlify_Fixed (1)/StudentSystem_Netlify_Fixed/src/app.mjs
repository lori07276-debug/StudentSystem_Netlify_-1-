import {usernamePattern,emailPattern,normalizeEmail,validPassword,hashPassword,verifyPassword,makeToken,digestToken,getSessionToken,sessionCookie,sameOrigin} from './security.mjs';
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const baseHeaders = {'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const redirect = (location,cookie) => new Response(null,{status:303,headers:{...baseHeaders,Location:location,...(cookie?{'Set-Cookie':cookie}:{})}});
const layout = (title,content,user,status=200)=>new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} - Student Records</title><link rel="stylesheet" href="/style.css"></head><body><header class="topbar"><a class="brand" href="/">Student Records</a>${user?`<nav class="nav"><a href="/dashboard">Dashboard</a>${user.role==='admin'?'<a href="/students">Students</a>':''}</nav><form method="post" action="/logout" class="logout-form"><span><strong>${esc(user.username)}</strong> <span class="role-tag">${esc(user.role)}</span></span><button class="btn btn-light">Logout</button></form>`:''}</header><main class="page">${content}</main></body></html>`,{status,headers:baseHeaders});
const error = message => message?`<p class="error" role="alert">${esc(message)}</p>`:'';
const field = (label,name,value='',attrs='')=>`<label for="${name}">${esc(label)}</label><input id="${name}" name="${name}" value="${esc(value)}" ${attrs} required>`;
const login = (identifier='',message='',status=200)=>layout('Login',`<section class="card narrow"><h1>Login</h1>${error(message)}<form method="post" action="/login">${field('Username or email','identifier',identifier,'autocomplete="username" maxlength="120" autofocus')}${field('Password','password','','type="password" autocomplete="current-password" maxlength="72"')}<button class="btn btn-block">Login</button></form><p class="switch">Need a student account? <a href="/register">Register</a></p></section>`,null,status);
const register = (v={},message='',status=200)=>layout('Register',`<section class="card narrow"><h1>Register</h1><p class="muted intro">Enter your student details to create your account.</p>${error(message)}<form method="post" action="/register">${field('Student number','student_no',v.student_no,'maxlength="20" autofocus')}${field('Full name','full_name',v.full_name,'maxlength="100" autocomplete="name"')}${field('Course','course',v.course,'maxlength="100"')}<label for="year_level">Year level</label><select id="year_level" name="year_level" required><option value="">Choose year level</option>${[1,2,3,4,5,6].map(y=>`<option value="${y}" ${Number(v.year_level)===y?'selected':''}>${y}</option>`).join('')}</select>${field('Email','email',v.email,'type="email" maxlength="120" autocomplete="email"')}${field('Choose a username','username',v.username,'maxlength="30" autocomplete="username" pattern="[A-Za-z0-9_]{3,30}"')}${field('Password','password','','type="password" minlength="8" maxlength="72" autocomplete="new-password"')}${field('Confirm password','confirm','','type="password" minlength="8" maxlength="72" autocomplete="new-password"')}<button class="btn btn-block">Create account</button></form><p class="switch">Already have an account? <a href="/login">Login</a></p></section>`,null,status);
const safeId = v => /^\d+$/.test(v||'') && Number(v)>0 && Number(v)<=2147483647 ? Number(v):null;
const trimmed = (form,k)=>String(form.get(k)??'').trim();
async function dashboard(db,user) {
  if (user.role!=='admin') {
    const row = await db.student(user.student_id);
    const details = row? `<section class="card"><h2>Your student record</h2><dl class="details">${[['Student number','student_no'],['Name','full_name'],['Course','course'],['Year level','year_level'],['Email','email']].map(([name,key])=>`<dt>${name}</dt><dd>${esc(row[key])}</dd>`).join('')}</dl><p class="muted note">To change any of these details, ask the school office.</p></section>` : '<p class="empty">Your account is not linked to a student record. Ask the school office.</p>';
    return layout('Dashboard',`<div class="toolbar"><h1>Welcome, ${esc(row?.full_name||user.username)}</h1></div>${details}`,user);
  }
  const {total,accounts,years,recent}=await db.dashboard();
  const max=Math.max(1,...years.map(x=>x.count));
  return layout('Dashboard',`<div class="toolbar"><h1>Welcome, ${esc(user.username)}</h1><a class="btn" href="/student-form">Add student</a></div><div class="grid"><section class="card wide stat"><p class="stat-number">${total}</p><p class="stat-label">Students on record</p><p class="muted">${accounts} of them can log in.</p><a href="/students">View all students</a></section><section class="card wide"><h2>Students per year level</h2>${years.length?`<ul class="bars">${years.map(y=>`<li><span class="bar-label">Year ${y.year_level}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.round(100*y.count/max)}%"></span></span><span class="bar-count">${y.count}</span></li>`).join('')}</ul>`:'<p class="muted">No students yet.</p>'}</section><section class="card wide full"><h2>Recently added</h2>${recent.length?`<ul class="recent">${recent.map(r=>`<li><strong>${esc(r.full_name)}</strong><span>${esc(r.course)}</span><span class="muted">${esc(r.student_no)}</span></li>`).join('')}</ul>`:'<p class="muted">Nothing here yet.</p>'}</section></div>`,user);
}
const studentForm=(user,v={},id=null,message='',status=200)=>layout(id?'Edit student':'Add student',`<section class="card"><h1>${id?'Edit student':'Add student'}</h1>${error(message)}<form method="post" action="/student-form"><input type="hidden" name="id" value="${id||''}">${field('Student number','student_no',v.student_no,'maxlength="20"')}${field('Full name','full_name',v.full_name,'maxlength="100"')}${field('Course','course',v.course,'maxlength="100"')}<label for="year_level">Year level</label><select name="year_level" id="year_level">${[1,2,3,4,5,6].map(y=>`<option value="${y}" ${Number(v.year_level||1)===y?'selected':''}>${y}</option>`).join('')}</select>${field('Email','email',v.email,'type="email" maxlength="120"')}<div class="form-actions"><button class="btn">Save student</button><a href="/students" class="btn btn-light">Cancel</a></div></form></section>`,user,status);
async function studentList(db,user,search) {
  const rows=await db.students(search);
  return layout('Students',`<div class="toolbar"><h1>Students <span class="count">${rows.length}</span></h1><a class="btn" href="/student-form">Add student</a></div><form method="get" action="/students" class="search"><label class="sr-only" for="q">Search students</label><input name="q" id="q" value="${esc(search)}" placeholder="Search by student no., name or course"><button class="btn">Search</button><a class="btn btn-light" href="/students">Clear</a></form>${rows.length?`<div class="table-wrap"><table><thead><tr>${['Student no.','Name','Course','Year','Email','Login account','Actions'].map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${['student_no','full_name','course','year_level','email','username'].map(k=>`<td>${esc(r[k]??'None yet')}</td>`).join('')}<td class="actions"><a class="btn btn-light btn-small" href="/student-form?id=${r.id}">Edit</a><a class="btn btn-danger btn-small" href="/delete?id=${r.id}">Delete</a></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">No students found.</p>'}`,user);
}
export function createHandler(db) {
  async function startSession(request,user) {
    // Remove old session before issuing a new independently generated token.
    const prior=getSessionToken(request);
    if(prior) await db.deleteSession(digestToken(prior));
    const token=makeToken();
    await db.createSession(user.id,digestToken(token));
    return redirect('/dashboard',sessionCookie(token,request));
  }
  return async request=>{
    const url=new URL(request.url);
    const aliases={'/index.php':'/','/login.php':'/login','/register.php':'/register','/dashboard.php':'/dashboard','/logout.php':'/logout','/students.php':'/students','/student_form.php':'/student-form','/delete.php':'/delete'};
    const path=aliases[url.pathname]||url.pathname;
    try{
      if(!['GET','POST'].includes(request.method)) return layout('Method not allowed','<p class="error">Method not allowed.</p>',null,405);
      const post=request.method==='POST';
      if(post && !sameOrigin(request)) return layout('Invalid request','<p class="error">Invalid request. Open the site and submit the form again.</p>',null,403);
      const token=getSessionToken(request);
      const user=token?await db.getSession(digestToken(token)):null;
      if(path==='/') return redirect(user?'/dashboard':'/login');
      if(path==='/login') {
        if(user) return redirect('/dashboard');
        if(!post) return login();
        const form=await request.formData();
        const identifier=trimmed(form,'identifier'),password=form.get('password');
        if(!identifier||identifier.length>120||!validPassword(password)) return login(identifier,'Incorrect username/email or password.',401);
        const found=await db.findUser(identifier);
        if(!found || !await verifyPassword(password,found.password_hash)) return login(identifier,'Incorrect username/email or password.',401);
        return startSession(request,found);
      }
      if(path==='/register') {
        if(user) return redirect('/dashboard');
        if(!post) return register();
        const form=await request.formData();
        const v={student_no:trimmed(form,'student_no'),full_name:trimmed(form,'full_name'),course:trimmed(form,'course'),year_level:Number(form.get('year_level')),email:normalizeEmail(form.get('email')),username:trimmed(form,'username')};
        const password=form.get('password');
        if(!v.student_no||v.student_no.length>20||!v.full_name||v.full_name.length>100||!v.course||v.course.length>100||!Number.isInteger(v.year_level)||v.year_level<1||v.year_level>6||!emailPattern.test(v.email)||v.email.length>120||!usernamePattern.test(v.username)) return register(v,'Enter valid student details and a username (3–30 letters, digits or underscores).',400);
        if(!validPassword(password)||password!==form.get('confirm')) return register(v,'Use 8–72 bytes for your password and make both passwords match.',400);
        const record=await db.matchStudent(v.student_no,v.email);
        let created;
        try {
          const hash=await hashPassword(password);
          // Existing school records are never overwritten by registration.
          created=record?await db.createUser(v.username,hash,record.id):await db.registerNewStudent(v,hash);
        }
        catch(ex){if(ex.code==='23505')return register(v,'Student number, email or username is already in use. Please log in or contact the administrator.',409);throw ex;}
        return startSession(request,created);
      }
      if(path==='/logout') {
        if(!post) return redirect(user?'/dashboard':'/login');
        if(token)await db.deleteSession(digestToken(token));
        return redirect('/login',sessionCookie('',request,true));
      }
      if(!user) return redirect('/login',token?sessionCookie('',request,true):undefined);
      if(path==='/dashboard'&&!post) return dashboard(db,user);
      if(user.role!=='admin') return layout('Access denied','<p class="error">Only administrators can access that page.</p><a href="/dashboard">Back to dashboard</a>',user,403);
      if(path==='/students'&&!post) return studentList(db,user,(url.searchParams.get('q')||'').slice(0,120));
      if(path==='/student-form') {
        if(!post){
          const id=safeId(url.searchParams.get('id'));
          const record=id?await db.student(id):{};
          if(!record)return redirect('/students');
          return studentForm(user,record,id);
        }
        const form=await request.formData();
        const id=safeId(form.get('id'));
        const v={student_no:trimmed(form,'student_no'),full_name:trimmed(form,'full_name'),course:trimmed(form,'course'),year_level:Number(form.get('year_level')),email:normalizeEmail(form.get('email'))};
        if(!v.student_no||v.student_no.length>20||!v.full_name||v.full_name.length>100||!v.course||v.course.length>100||!Number.isInteger(v.year_level)||v.year_level<1||v.year_level>6||!emailPattern.test(v.email)||v.email.length>120)return studentForm(user,v,id,'Enter valid details in every field.',400);
        try {await db.saveStudent(id,v);}catch(ex){if(ex.code==='23505')return studentForm(user,v,id,'Student number or email already exists.',409);throw ex;}
        return redirect('/students');
      }
      if(path==='/delete') {
        if(post){const form=await request.formData();const id=safeId(form.get('id'));if(id)await db.deleteStudent(id);return redirect('/students');}
        const id=safeId(url.searchParams.get('id')); const row=id?await db.student(id):null;
        if(!row)return redirect('/students');
        return layout('Delete student',`<section class="card"><h1>Delete student?</h1><p class="intro">Delete ${esc(row.full_name)} and their login account? This cannot be undone.</p><form method="post" action="/delete"><input type="hidden" name="id" value="${id}"><button class="btn btn-danger">Delete</button> <a class="btn btn-light" href="/students">Cancel</a></form></section>`,user);
      }
      return layout('Not found','<p class="empty">Page not found.</p>',user,404);
    } catch(ex) {
      console.error('Student Records request failed:',ex.code||ex.name,ex.message);
      return layout('Something went wrong','<p class="error">The system could not complete your request. Try again or contact the school office.</p>',null,500);
    }
  };
}
