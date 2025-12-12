// pages/index/project_detail.js
Page({
  data: {
    project: null, // 原始项目数据
    projectInfo: {}, // 格式化后的项目信息
    projectStatus: '', // 项目状态文本
    statusClass: '', // 状态样式类
    projectProgress: 0, // 项目进度(百分比)
    isLoading: true, // 加载状态
    errorMsg: '', // 错误提示
    showDeleteModal: false, // 删除确认弹窗
    showTerminateModal: false // 终止确认弹窗
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    const projectId = options.id;
    if (!projectId) {
      this.setData({
        isLoading: false,
        errorMsg: '项目ID不存在'
      });
      return;
    }
    this.getProjectData(projectId);
  },

  /**
   * 获取项目数据并格式化
   */
  getProjectData(projectId) {
    // 从本地存储获取数据
    const project = wx.getStorageSync('current_project');
    
    // 确保 project 存在且 ID 匹配，防止缓存脏数据
    if (project && project.id === parseInt(projectId)) {
      this.formatProjectData(project);
      this.setData({ isLoading: false });
    } else {
      // 本地数据无效时从接口获取 (确保这个API地址是正确的，我这里用了一个占位符)
      this.fetchProjectFromApi(projectId);
    }
  },

  /**
   * 格式化项目数据（适配WXML展示）
   */
  formatProjectData(project) {
    // 处理状态文本和样式
    let projectStatus, statusClass;
    let projectProgress; // 声明 projectProgress 变量

    switch (project.status) {
      case 'not_started': // 新增：未开始状态
        projectStatus = '未开始';
        statusClass = 'not_started';
        projectProgress = 0; // 未开始的项目进度为0
        break;
      case 'doing':
        projectStatus = '进行中';
        statusClass = 'doing';
        projectProgress = project.progress || 60; // 进行中，如果没有progress字段，默认60%
        break;
      case 'pending': // 待验收
        projectStatus = '待验收';
        statusClass = 'pending';
        projectProgress = project.progress || 90; // 待验收，如果没有progress字段，默认90%
        break;
      case 'terminated':
        projectStatus = '已终止';
        statusClass = 'terminated';
        projectProgress = 100; // 已终止的项目进度为100%
        break;
      case 'completed': // 新增：已完成状态
        projectStatus = '已完成';
        statusClass = 'completed';
        projectProgress = 100; // 已完成的项目进度为100%
        break;
      default:
        projectStatus = '未知状态';
        statusClass = 'unknown'; // 建议给未知状态一个默认的class
        projectProgress = 0; // 未知状态进度默认为0
        console.warn('项目状态未知:', project.status);
    }

    // 格式化日期（假设后端返回的是ISO格式字符串）
    const formatDate = (dateStr) => {
      if (!dateStr) return '未设置';
      try { // 尝试解析日期，防止无效日期字符串导致错误
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return '无效日期'; // 检查日期是否有效
        return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
      } catch (e) {
        console.error("日期格式化错误:", e);
        return '格式错误';
      }
    };

    // 组装展示用数据
    const projectInfo = {
      name: project.name || '未命名项目',
      code: project.code || '无编号',
      subcontractorName: project.subcontractor?.company_name || '未知', // 适配分包商对象
      leader: project.subcontractor_leader?.username || '未指定', // 负责人
      phone: project.subcontractor_leader?.phone || '未填写', // 联系电话
      location: project.location || '未设置',
      startDate: formatDate(project.start_date),
      createDate: formatDate(project.create_time),
      endDate: formatDate(project.end_date) || '未设置'
    };

    this.setData({
      project, // 保留原始数据
      projectInfo,
      projectStatus,
      statusClass,
      projectProgress // 确保这里设置了 projectProgress
    });

    // 设置页面标题
    wx.setNavigationBarTitle({ title: projectInfo.name });
  },

  fetchProjectFromApi(projectId) {
    wx.showLoading({ title: '加载中' });
    wx.request({
      url: `http://localhost:8000/projects/${projectId}/`, // 请替换为您的实际后端地址
      method: 'GET',
      header: {
        'Authorization': `Bearer ${wx.getStorageSync('token')}`
      },
      success: (res) => {
        if (res.statusCode === 200 && res.data) { // 假设返回的是单个项目对象，而不是data数组
          this.formatProjectData(res.data); // 直接传递res.data
          wx.setStorageSync('current_project', res.data); // 缓存数据
        } else {
          this.setData({ errorMsg: res.data.msg || '获取数据失败' });
          wx.showToast({ title: res.data.msg || '获取数据失败', icon: 'none' });
        }
      },
      fail: (err) => {
        this.setData({ errorMsg: `网络错误：${err.errMsg}` });
        wx.showToast({ title: `网络错误：${err.errMsg}`, icon: 'none' });
      },
      complete: () => {
        this.setData({ isLoading: false });
        wx.hideLoading();
      }
    });
  },

  /**
   * 导航返回上一页
   */
  navigateBack() {
    wx.navigateBack({ delta: 1 });
  },

  /**
   * 功能按钮点击事件
   */
  managePersonnel() {
    wx.navigateTo({ url: `/pages/manage/personnel/manage?id=${this.data.project.id}` });
  },

  checkAttendance() {
    wx.navigateTo({ url: `/pages/manage/attendance/list?id=${this.data.project.id}` });
  },

  identifyHazards() {
    wx.navigateTo({ url: `/pages/manage/hazards/list?id=${this.data.project.id}` });
  },

  safetyInspection() {
    wx.navigateTo({ url: `/pages/manage/inspection/daily?id=${this.data.project.id}` });
  },

  editProject() {
    wx.navigateTo({  url: `/pages/manage/index/project_edit?id=${this.data.project.id}` });
  },

  terminateProject() {
    // 已终止项目不重复显示弹窗
    if (this.data.project.status === 'terminated') {
      wx.showToast({ title: '项目已终止', icon: 'none' });
      return;
    }
    this.setData({ showTerminateModal: true });
  },

  satisfactionSurvey() {
    wx.navigateTo({ url: `/pages/manage/survey/index?id=${this.data.project.id}` });
  },

  exportData() {
    wx.showLoading({ title: '导出中' });
    // 模拟导出接口调用
    setTimeout(() => {
      wx.hideLoading();
      wx.showToast({ title: '数据导出成功' });
    }, 1500);
  },


  showDeleteConfirm() {
    this.setData({ showDeleteModal: true });
  },

  hideDeleteModal() {
    this.setData({ showDeleteModal: false });
  },

  deleteProject() {
    wx.showLoading({ title: '删除中' });
    // 调用删除接口
    wx.request({
      url: `http://localhost:8000/projects/${this.data.project.id}/`, // 请替换为您的实际后端地址
      method: 'DELETE',
      header: {
        'Authorization': `Bearer ${wx.getStorageSync('token')}`
      },
      success: (res) => {
        if (res.statusCode === 204 || res.data.code === 200) {
          wx.showToast({ title: '删除成功' });
          // 延迟返回列表页
          setTimeout(() => {
            wx.navigateBack({ delta: 1 });
          }, 1000);
        } else {
          wx.showToast({ title: res.data.msg || '删除失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络错误', icon: 'none' });
      },
      complete: () => {
        wx.hideLoading();
        this.hideDeleteModal();
      }
    });
  },

  hideTerminateModal() {
    this.setData({ showTerminateModal: false });
  },

  confirmTerminate() {
    wx.showLoading({ title: '处理中' });
    // 调用终止接口
    wx.request({
      url: `http://localhost:8000/projects/${this.data.project.id}/`, // 请替换为您的实际后端地址
      method: 'PUT',
      header: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${wx.getStorageSync('token')}`
      },
      data: { status: 2 },
      success: (res) => {
        if (res.statusCode === 200) {
          wx.showToast({ title: '项目已终止' });
          // 更新本地数据和页面状态
          const updatedProject = { ...this.data.project, status: 'terminated' };
          wx.setStorageSync('current_project', updatedProject);
          this.formatProjectData(updatedProject);
        } else {
          wx.showToast({ title: res.data.msg || '操作失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络错误', icon: 'none' });
      },
      complete: () => {
        wx.hideLoading();
        this.hideTerminateModal();
      }
    });
  },
  stopPropagation() {},
  onPullDownRefresh() {
    this.setData({ isLoading: true });
    this.fetchProjectFromApi(this.data.project.id); 
    wx.stopPullDownRefresh();
  }
});