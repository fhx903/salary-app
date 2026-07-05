// 数据库模块 - 使用JSON文件存储在D盘
// 无需安装任何数据库软件
const fs = require('fs');
const path = require('path');

// 数据库文件存储在D盘
const DB_DIR = 'D:/salary-app-data';
const DB_FILE = path.join(DB_DIR, 'database.json');

// 默认数据
const defaultData = {
  users: [
    { id: 1, username: 'boss', password: 'boss123', name: '老板', role: 'boss', salary: 0, workDays: 0 },
    { id: 2, username: 'emp001', password: '123456', name: '张三', role: 'employee', salary: 5000, workDays: 22 },
    { id: 3, username: 'emp002', password: '123456', name: '李四', role: 'employee', salary: 4500, workDays: 20 },
    { id: 4, username: 'emp003', password: '123456', name: '王五', role: 'employee', salary: 5500, workDays: 21 },
  ],
  leaveRequests: [],
  nextUserId: 5,
  nextLeaveId: 1,
};

// 读取数据库
function readDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.log('读取数据库文件失败，使用默认数据:', err.message);
  }
  return null;
}

// 写入数据库
function writeDB(data) {
  try {
    // 确保目录存在
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    console.log('数据已保存到:', DB_FILE);
  } catch (err) {
    console.error('保存数据失败:', err.message);
  }
}

// 初始化数据库
function initDatabase() {
  console.log('数据库文件位置:', DB_FILE);

  let data = readDB();

  if (!data) {
    // 首次运行，创建默认数据
    console.log('首次运行，创建默认数据...');
    data = JSON.parse(JSON.stringify(defaultData));
    writeDB(data);
    console.log('默认账号:');
    console.log('  老板 -> 用户名: boss, 密码: boss123');
    console.log('  员工 -> 用户名: emp001, 密码: 123456');
    console.log('  员工 -> 用户名: emp002, 密码: 123456');
    console.log('  员工 -> 用户名: emp003, 密码: 123456');
  }

  return data;
}

// 保存数据
function saveData(data) {
  writeDB(data);
}

module.exports = { initDatabase, saveData };