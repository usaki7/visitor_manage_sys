// pages/manage/safety/safety.js
Page({
  data: {
    // 页面基础信息
    currentDate: '',

    // 统计（占位，可由后端返回）
    stats: {
      totalCount: 0,
      workerCount: 0,
      visitorCount: 0,
      managerCount: 0,
      weekChange: 0
    },

    // 最近报告（WXML 中用于渲染）
    recentReports: [],

    // UI 状态
    showNoticeModal: false,
    showReportFilter: false,
    isEditMode: false,
    noticeForm: {},

    // 其它（如果后续需要可以扩展）
  },

  onLoad(options) {
    console.log('safety page onLoad, options:', options);
    // 设置当前日期显示
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    this.setData({ currentDate: `${yyyy}-${mm}-${dd}` });

    // 初始加载最近报告（可替换为真实后端调用）
    this.fetchRecentReports();
  },

  onShow() {
    // 如果需要在页面显示时刷新数据，可以在这里实现
    // 目前不做额外刷新逻辑
  },

  /* -----------------------
     最近报告（示例：可替换为真实接口）
     ----------------------- */
  fetchRecentReports() {
    console.log('fetchRecentReports: 获取最近报告（示例）');
    // 示例静态数据，建议替换为 wx.request 到后端接口
    const sample = [
      { id: 101, title: '设备巡检隐患', type: '巡检', date: '2025-09-20', status: '已确认' },
      { id: 102, title: '安全培训记录', type: '培训', date: '2025-09-18', status: '待处理' },
      { id: 103, title: '施工区安全隐患', type: '施工', date: '2025-09-15', status: '已确认' }
    ];
    this.setData({ recentReports: sample }, () => {
      console.log('recentReports 已设置，count=', this.data.recentReports.length);
    });
  },

  /* -----------------------
     安全须知 & 报告 跳转 / 操作
     这些方法与 WXML 按钮绑定，保持简单导航行为
     ----------------------- */
  navigateToAddGuideline() {
    wx.navigateTo({ url: '/pages/manage/safety/createSI' });
  },

  navigateToGuidelineDetail(e) {
    // 支持直接传入 event 或手动调用（传 object）
    const type = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.type)
      || (typeof e === 'string' ? e : undefined);
    if (!type) {
      wx.showToast({ title: '未指定须知类型', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: `/pages/manage/safety/SGDetail?type=${encodeURIComponent(type)}` });
  },

  navigateToEditGuideline(e) {
    const type = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.type)
      || (typeof e === 'string' ? e : undefined);
    if (!type) {
      wx.showToast({ title: '未指定须知类型', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: `/pages/manage/safety/guideline-edit?type=${encodeURIComponent(type)}` });
  },
  navigateToMatchSP(){
    wx.navigateTo({
      url:'/pages/manage/safety/matchSP'
    })
  },

  exportReport() {
    // 示例导出逻辑：若需对接后端，可发起请求并下载文件
    wx.showToast({ title: '正在导出（示例）', icon: 'loading', duration: 1000 });
    // TODO: 替换为真实导出逻辑
    setTimeout(() => {
      wx.showToast({ title: '导出完成，已保存到本地（示例）', icon: 'success' });
    }, 1200);
  },

  viewReportDetail(e) {
    const id = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.id : undefined;
    if (!id) {
      wx.showToast({ title: '报告ID缺失', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: `/pages/manage/safety/report-detail?id=${id}` });
  },

  /* -----------------------
     通用（WXML 绑定占位方法）
     ----------------------- */
  openNotifyList() {
    wx.navigateTo({ url: '/pages/notify/list' });
  },

  showUserMenu() {
    wx.showActionSheet({
      itemList: ['个人中心', '退出登录'],
      success: (res) => {
        if (res.tapIndex === 1) {
          wx.clearStorageSync();
          wx.reLaunch({ url: '/pages/login/index' });
        } else {
          wx.navigateTo({ url: '/pages/user/profile' });
        }
      }
    });
  },

  openAddNotice() {
    this.setData({ showNoticeModal: true, isEditMode: false, noticeForm: {} });
  },

  openEditNotice(item) {
    this.setData({ showNoticeModal: true, isEditMode: true, noticeForm: item || {} });
  },

  openPreviewNotice(id) {
    if (!id) {
      wx.showToast({ title: '预览ID缺失', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: `/pages/manage/safety/preview?id=${id}` });
  },

  openReportFilter() {
    this.setData({ showReportFilter: true });
  },

  applyReportFilter() {
    // 关闭筛选并可根据筛选参数刷新 recentReports
    this.setData({ showReportFilter: false });
    // TODO: 根据筛选条件调用接口更新 recentReports
  },

  // 阻止冒泡（空实现）
  stopPropagation() {}
});