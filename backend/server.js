// 工资管理系统后端服务器
// 使用 Node.js 内置模块，无需安装任何外部依赖
const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const { initDatabase, saveData } = require('./db');

// 初始化数据库
let dbData = initDatabase();

// 服务器配置
const PORT = 3002;
const HOST = '0.0.0.0';

// 辅助函数：解析请求体
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(new Error('请求体格式错误'));
      }
    });
    req.on('error', reject);
  });
}

// 辅助函数：发送JSON响应
function sendJSON(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

// 保存数据库
function saveDB() {
  saveData(dbData);
}

// 路由处理
async function handleRequest(req, res) {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method.toUpperCase();

  // 处理 OPTIONS 请求 (跨域预检)
  if (method === 'OPTIONS') {
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  // ==================== 提供静态文件 (手机App页面) ====================
  if (method === 'GET') {
    // 如果是根路径，返回 index.html
    let filePath = path.join(__dirname, 'public', pathname === '/' ? 'index.html' : pathname);
    // 安全检查：防止目录遍历攻击
    const resolvedPath = path.resolve(filePath);
    if (resolvedPath.startsWith(path.resolve(__dirname, 'public'))) {
      if (fs.existsSync(resolvedPath)) {
        const ext = path.extname(resolvedPath).toLowerCase();
        const contentTypes = {
          '.html': 'text/html; charset=utf-8',
          '.css': 'text/css; charset=utf-8',
          '.js': 'application/javascript; charset=utf-8',
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.ico': 'image/x-icon',
        };
        const contentType = contentTypes[ext] || 'application/octet-stream';
        const content = fs.readFileSync(resolvedPath);
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
        return;
      }
    }
  }

  try {
    // ==================== 登录接口 ====================
    if (pathname === '/api/login' && method === 'POST') {
      const body = await parseBody(req);
      const { username, password } = body;

      if (!username || !password) {
        return sendJSON(res, 200, { success: false, message: '请输入用户名和密码' });
      }

      const user = dbData.users.find((u) => u.username === username && u.password === password);

      if (!user) {
        return sendJSON(res, 200, { success: false, message: '用户名或密码错误' });
      }

      return sendJSON(res, 200, {
        success: true,
        message: '登录成功',
        user: {
          id: user.id,
          username: user.username,
          name: user.name,
          role: user.role,
          salary: user.salary,
          workDays: user.workDays,
        },
      });
    }

    // ==================== 员工接口 ====================

    // 获取员工个人信息
    if (pathname.startsWith('/api/employee/info/') && method === 'GET') {
      const userId = parseInt(pathname.split('/').pop());
      const user = dbData.users.find((u) => u.id === userId);

      if (!user) {
        return sendJSON(res, 200, { success: false, message: '员工不存在' });
      }

      return sendJSON(res, 200, {
        success: true,
        data: {
          id: user.id,
          username: user.username,
          name: user.name,
          salary: user.salary,
          workDays: user.workDays,
        },
      });
    }

    // 获取员工的请假记录
    if (pathname.startsWith('/api/employee/leave-requests/') && method === 'GET') {
      const userId = parseInt(pathname.split('/').pop());
      const requests = dbData.leaveRequests
        .filter((r) => r.userId === userId)
        .sort((a, b) => b.createdAt - a.createdAt);

      return sendJSON(res, 200, { success: true, data: requests });
    }

    // 员工提交请假申请
    if (pathname === '/api/employee/leave-request' && method === 'POST') {
      const body = await parseBody(req);
      const { userId, reason, startDate, endDate } = body;

      if (!userId || !reason || !startDate || !endDate) {
        return sendJSON(res, 200, { success: false, message: '请填写完整的请假信息' });
      }

      const newRequest = {
        id: dbData.nextLeaveId++,
        userId: userId,
        reason: reason,
        startDate: startDate,
        endDate: endDate,
        status: 'pending',
        replyMessage: '',
        createdAt: Date.now(),
      };

      dbData.leaveRequests.push(newRequest);
      saveDB();

      return sendJSON(res, 200, { success: true, message: '请假申请已提交', id: newRequest.id });
    }

    // ==================== 老板接口 ====================

    // 获取所有员工列表
    if (pathname === '/api/boss/employees' && method === 'GET') {
      const employees = dbData.users
        .filter((u) => u.role === 'employee')
        .map((u) => ({ id: u.id, username: u.username, name: u.name, salary: u.salary, workDays: u.workDays }));

      return sendJSON(res, 200, { success: true, data: employees });
    }

    // 添加员工
    if (pathname === '/api/boss/employee' && method === 'POST') {
      const body = await parseBody(req);
      const { username, password, name, salary } = body;

      if (!username || !password || !name) {
        return sendJSON(res, 200, { success: false, message: '请填写完整的员工信息(用户名、密码、姓名)' });
      }

      // 检查用户名是否已存在
      const existing = dbData.users.find((u) => u.username === username);
      if (existing) {
        return sendJSON(res, 200, { success: false, message: '用户名已存在' });
      }

      const newUser = {
        id: dbData.nextUserId++,
        username: username,
        password: password,
        name: name,
        role: 'employee',
        salary: salary || 0,
        workDays: 0,
      };

      dbData.users.push(newUser);
      saveDB();

      return sendJSON(res, 200, { success: true, message: '添加员工成功', id: newUser.id });
    }

    // 删除员工
    if (pathname.startsWith('/api/boss/employee/') && method === 'DELETE') {
      const userId = parseInt(pathname.split('/').pop());
      const index = dbData.users.findIndex((u) => u.id === userId && u.role === 'employee');

      if (index === -1) {
        return sendJSON(res, 200, { success: false, message: '员工不存在' });
      }

      dbData.users.splice(index, 1);
      // 同时删除该员工的请假记录
      dbData.leaveRequests = dbData.leaveRequests.filter((r) => r.userId !== userId);
      saveDB();

      return sendJSON(res, 200, { success: true, message: '删除员工成功' });
    }

    // 修改员工薪资
    if (pathname.startsWith('/api/boss/employee/') && method === 'PUT' && pathname.endsWith('/salary')) {
      const parts = pathname.split('/');
      const userId = parseInt(parts[4]); // /api/boss/employee/{id}/salary
      const body = await parseBody(req);
      const { salary } = body;

      if (salary === undefined || salary < 0) {
        return sendJSON(res, 200, { success: false, message: '请输入有效的薪资数额' });
      }

      const user = dbData.users.find((u) => u.id === userId);
      if (!user) {
        return sendJSON(res, 200, { success: false, message: '员工不存在' });
      }

      user.salary = salary;
      saveDB();

      return sendJSON(res, 200, { success: true, message: '薪资修改成功' });
    }

    // 获取所有待处理的请假申请
    if (pathname === '/api/boss/leave-requests' && method === 'GET') {
      const pendingRequests = dbData.leaveRequests
        .filter((r) => r.status === 'pending')
        .map((r) => {
          const user = dbData.users.find((u) => u.id === r.userId);
          return { ...r, userName: user ? user.name : '未知' };
        })
        .sort((a, b) => b.createdAt - a.createdAt);

      return sendJSON(res, 200, { success: true, data: pendingRequests });
    }

    // 回复请假申请
    if (pathname.startsWith('/api/boss/leave-request/') && method === 'PUT') {
      const leaveId = parseInt(pathname.split('/').pop());
      const body = await parseBody(req);
      const { status, replyMessage } = body;

      if (!status || !['approved', 'rejected'].includes(status)) {
        return sendJSON(res, 200, { success: false, message: '请选择批准或拒绝' });
      }

      const leaveReq = dbData.leaveRequests.find((r) => r.id === leaveId);
      if (!leaveReq) {
        return sendJSON(res, 200, { success: false, message: '请假申请不存在' });
      }

      leaveReq.status = status;
      leaveReq.replyMessage = replyMessage || '';
      saveDB();

      const statusText = status === 'approved' ? '批准' : '拒绝';
      return sendJSON(res, 200, { success: true, message: '已' + statusText + '该请假申请' });
    }

    // 未匹配到任何路由
    return sendJSON(res, 404, { success: false, message: '接口不存在' });
  } catch (err) {
    console.error('请求处理错误:', err.message);
    return sendJSON(res, 500, { success: false, message: '服务器内部错误: ' + err.message });
  }
}

// 创建服务器
const server = http.createServer(handleRequest);

// 启动服务器（如果端口被占用，自动尝试下一个端口）
function startServer(port) {
  server.listen(port, HOST, () => {
    console.log('========================================');
    console.log('  工资管理系统后端服务器已启动');
    console.log('  http://localhost:' + port);
    console.log('  手机访问请使用电脑的局域网IP地址');
    console.log('========================================');
    console.log('');
    console.log('  默认账号:');
    console.log('  老板 - 用户名: boss  密码: boss123');
    console.log('  员工 - 用户名: emp001  密码: 123456');
    console.log('  员工 - 用户名: emp002  密码: 123456');
    console.log('  员工 - 用户名: emp003  密码: 123456');
    console.log('');
    console.log('  (按 Ctrl+C 停止服务器)');
    console.log('');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log('端口 ' + port + ' 已被占用，尝试端口 ' + (port + 1) + ' ...');
      startServer(port + 1);
    } else {
      console.error('服务器启动失败:', err.message);
    }
  });
}

startServer(PORT);