const app = getApp();

Page({
  data: {
    navHeight: 60,            // 固定导航栏总高度（可直接修改此值）
    statusBarHeight: 20,      // 状态栏高度（不影响整体高度，仅用于内部定位）
    todoList: [],             // 今日待办
    gridList: [],             // 宫格菜单
    notices: []               // 公告/安全提示
  },

  onLoad() {
    // 无需动态计算，直接使用固定值
    // 如需调整高度，直接修改data中的navHeight即可
    
    // 加载数据
    this.initData();
  },

  /* 初始化首页数据 */
  initData() {
    // 1. 今日待办
    const todoList = [
      { id: 1, name: '今日团队签到未完成', count: 3 },
      { id: 2, name: '待处理安全隐患', count: 1 },
      { id: 3, name: '项目验收待签字', count: 0 }
    ];

    // 2. 宫格菜单
    const gridList = [
      { name: '签到', icon: '/images/icons/checkin.png', path: '/pages/contractor/checkin/checkin' },
      { name: '团队', icon: '/images/icons/personnel_management.png', path: '/pages/contractor/team/team' },
      { name: '安全检查', icon: '/images/icons/safety_check.png', path: '/pages/safety/index' },
      { name: '项目验收', icon: '/images/icons/project.png', path: '/pages/mine/accept/index' },
      { name: '历史记录', icon: '/images/icons/attendance_record.png', path: '/pages/mine/history/index' },
      { name: '危险源', icon: '/images/icons/hazard_identification.png', path: '/pages/safety/hazard/index' },
      { name: '添加成员', icon: '/images/icons/add-user.png', path: '/pages/team/add/index' },
      { name: '二维码', icon: '/images/icons/qrcode.png', path: '/pages/team/qrcode/index' }
    ];

    // 3. 公告
    const notices = [
      { id: 1, content: '进入施工现场，请务必佩戴安全帽' },
      { id: 2, content: '今日高温预警，注意防暑降温' }
    ];

    // 设置数据
    this.setData({ todoList, gridList, notices });
  },

  /* 今日待办点击 */
  goTodo(e) {
    const id = e.currentTarget.dataset.id;
    switch (id) {
      case 1:
        wx.switchTab({ url: '/pages/checkin/index' });
        break;
      case 2:
        wx.navigateTo({ url: '/pages/safety/hazard/index' });
        break;
      case 3:
        wx.navigateTo({ url: '/pages/mine/accept/index' });
        break;
      default:
        break;
    }
  },

  /* 宫格菜单点击 */
  onGridTap(e) {
    const path = e.currentTarget.dataset.path;
    if (path.startsWith('/pages')) {
      if (path === '/pages/checkin/index' ||
          path === '/pages/team/index'    ||
          path === '/pages/safety/index') {
        wx.switchTab({ url: path });
      } else {
        wx.navigateTo({ url: path });
      }
    }
  },

  /* 公告点击 */
  goNotice(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/notice/detail?id=${id}` });
  }
});
