// index.js
Page({
  data: {
    projectList: [],           // 原始：所有项目列表（不筛选）
    displayedProjectList: [],  // 新增：当前显示的项目列表（筛选后）
    currentFilter: 'all',      // 当前筛选状态
    isSearchPage: false,       // 是否显示搜索页面
    searchKeyword: '',         // 搜索关键词
    searchResult: [],          // 搜索结果
    searchHistory: [],         // 搜索历史
    totalCount: 0,             // 项目总数
    notStartedCount: 0,        // 未开始项目数
    doingCount: 0,             // 进行中项目数
    pendingCount: 0,           // 待验收项目数
    terminatedCount: 0,        // 已终止项目数
    completedCount: 0,         // 已完成项目数
    showQuickMenu: false,      // 是否显示快捷菜单
    menuAnimation: null,       // 菜单动画
    loading: false,            // 加载状态
    errorMsg: ''               // 错误信息
  },

  onLoad() {
    this.getProjectList();
    this.initMenuAnimation();
  },

  // 初始化菜单动画
  initMenuAnimation() {
    const animation = wx.createAnimation({
      duration: 300,
      timingFunction: 'ease-out'
    });
    this.animation = animation;
  },

  // 显示快捷菜单
  showQuickActions() {
    this.animation.bottom(0).step();
    this.setData({
      menuAnimation: this.animation.export(),
      showQuickMenu: true
    });
  },

  // 隐藏快捷菜单
  hideQuickMenu() {
    this.animation.bottom(-300).step();
    this.setData({
      menuAnimation: this.animation.export(),
      showQuickMenu: false
    });
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.setData({
      loading: true,
      errorMsg: ''
    });
    // 重新获取所有数据，然后会触发更新显示列表
    this.getProjectList(() => {
      wx.stopPullDownRefresh();
      this.setData({ loading: false });
    });
  },

  // 获取项目列表
  getProjectList(callback) {
    this.setData({ loading: true });

    wx.request({
      url: 'http://localhost:8000/projects/', // 替换为实际API地址
      method: 'GET',
      header: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${wx.getStorageSync('token')}` // 假设token已存储
      },
      success: (res) => {
        if (res.statusCode === 200) {
          const projectList = res.data.data || [];
          console.log('实际获取到的 projectList:', projectList); // 打印完整数据
          this.setData({ projectList }); // 存储所有项目
          this.calculateStatusCounts(); // 计算项目状态统计
          this.updateDisplayedProjectList(); // 新增：更新显示的项目列表
        } else {
          this.setData({
            errorMsg: `获取项目失败: ${res.data.msg || '未知错误'}`
          });
        }
      },
      fail: (err) => {
        this.setData({
          errorMsg: `网络请求失败: ${err.errMsg}`
        });
      },
      complete: () => {
        this.setData({ loading: false });
        callback && callback();
      }
    });
  },

  // 计算项目状态统计
  calculateStatusCounts() {
    const projects = this.data.projectList;
    this.setData({
      totalCount: projects.length,
      notStartedCount: projects.filter(p => p.status === 'not_started').length,
      doingCount: projects.filter(p => p.status === 'doing').length,
      pendingCount: projects.filter(p => p.status === 'pending').length,
      terminatedCount: projects.filter(p => p.status === 'terminated').length,
      completedCount: projects.filter(p => p.status === 'completed').length
    });
  },

  // 新增：根据 currentFilter 更新 displayedProjectList
  updateDisplayedProjectList() {
    const { projectList, currentFilter } = this.data;
    let filteredList = [];

    if (currentFilter === 'all') {
      filteredList = projectList;
    } else {
      filteredList = projectList.filter(project => project.status === currentFilter);
    }

    this.setData({
      displayedProjectList: filteredList
    });
  },

  // 筛选条件变化
  onFilterChange(e) {
    const status = e.currentTarget.dataset.status;
    this.setData({ currentFilter: status }, () => {
      this.updateDisplayedProjectList(); // 更新显示的项目列表
    });
  },

  // 跳转到项目详情
  goToProjectDetail(e) {
    console.log('我到了')
    const projectId = Number(e.currentTarget.dataset.id);
    const project = this.data.projectList.find(p => p.id === projectId); // 从原始 projectList 中查找

    if (project) {
      wx.setStorageSync('current_project', project);
      wx.navigateTo({
        url: `/pages/manage/index/project_detail?id=${projectId}`,
        fail: (err) => {
          console.error('跳转失败：', err);
        }
      });
    } else {
      wx.showToast({
        title: '项目数据不存在',
        icon: 'none'
      });
    }
  },

  // 显示项目操作菜单
  showActionSheet(e) {
    const projectId = e.currentTarget.dataset.id;
    wx.showActionSheet({
      itemList: ['项目验收', '终止项目', '导出数据'],
      success: (res) => {
        switch (res.tapIndex) {
          case 0:
            this.goToProjectAcceptance(projectId);
            break;
          case 1:
            this.terminateProject(projectId);
            break;
          case 2:
            this.exportProjectData(projectId);
            break;
        }
      }
    });
  },

  // 项目验收（调用后端接口）
  goToProjectAcceptance(projectId) {
    wx.navigateTo({
      url: `/pages/manage/acceptance/acceptance?id=${projectId}`
    });
  },

  // 终止项目（调用后端接口）
  terminateProject(projectId) {
    wx.showModal({
      title: '终止项目',
      content: '请输入终止原因',
      editable: true,
      success: (res) => {
        if (res.confirm && res.content.trim()) {
          wx.showLoading({ title: '处理中' });

          wx.request({
            url: `https://your-api-domain.com/api/projects/${projectId}/`,
            method: 'PUT',
            header: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${wx.getStorageSync('token')}`
            },
            data: {
              status: 'terminated',
              termination_reason: res.content
            },
            success: (res) => {
              if (res.statusCode === 200) {
                wx.showToast({ title: '项目已终止' });
                this.onPullDownRefresh(); // 刷新项目列表
              } else {
                wx.showToast({
                  title: res.data.msg || '终止失败',
                  icon: 'none'
                });
              }
            },
            fail: (err) => {
              wx.showToast({
                title: '网络错误，请重试',
                icon: 'none'
              });
            },
            complete: () => {
              wx.hideLoading();
            }
          });
        } else if (res.confirm) {
          wx.showToast({ title: '请输入终止原因', icon: 'none' });
        }
      }
    });
  },

  // 导出项目数据
  exportProjectData(projectId) {
    wx.showLoading({ title: '导出中' });

    wx.request({
      url: `https://your-api-domain.com/api/projects/${projectId}/export/`,
      method: 'GET',
      header: {
        'Authorization': `Bearer ${wx.getStorageSync('token')}`
      },
      success: (res) => {
        if (res.statusCode === 200) {
          // 处理导出数据（可能需要下载URL或文件内容）
          wx.showToast({ title: '导出成功' });
        } else {
          wx.showToast({
            title: res.data.msg || '导出失败',
            icon: 'none'
          });
        }
      },
      fail: (err) => {
        wx.showToast({
          title: '网络错误，请重试',
          icon: 'none'
        });
      },
      complete: () => {
        wx.hideLoading();
      }
    });
  },

  // 跳转到创建项目
  goToCreateProject() {
    this.hideQuickMenu();
    wx.navigateTo({
      url: '/pages/manage/index/project_add'
    });
  },

  // 跳转到安全检查
  goToSafetyCheck() {
    this.hideQuickMenu();
    wx.navigateTo({
      url: '/pages/manage/safetyCheck/safetyCheck'
    });
  },

  // 搜索功能
  onSearch() {
    this.setData({
      isSearchPage: true,
      searchKeyword: '',
      searchResult: []
    });

    // 从本地存储加载搜索历史
    const history = wx.getStorageSync('search_history') || [];
    this.setData({ searchHistory: history });
  },

  // 取消搜索，返回主页面
  cancelSearch() {
    this.setData({
      isSearchPage: false,
      searchKeyword: '',
      searchResult: []
    });
  },

  // 搜索输入变化
  onSearchInput(e) {
    const keyword = e.detail.value.trim();
    this.setData({ searchKeyword: keyword });

    if (keyword.length >= 2) { // 至少输入2个字符才触发搜索
      this.performSearch(keyword);
    } else {
      this.setData({ searchResult: [] });
    }
  },

  // 执行搜索（本地筛选）
  performSearch(keyword) {
    const allProjects = [...this.data.projectList]; // 获取所有项目

    // 搜索功能是独立的，它应该在所有项目（allProjects）中进行搜索，
    // 而不是在当前筛选后的 displayedProjectList 中搜索。
    // 如果您希望搜索结果也受 currentFilter 影响，则需要调整这里的逻辑。
    // 目前保持在 allProjects 中搜索。

    const result = allProjects.filter(item => {
      return item.name.includes(keyword) ||
             item.code.includes(keyword) ||
             (item.subcontractor && item.subcontractor.company_name && item.subcontractor.company_name.includes(keyword));
    });

    this.setData({ searchResult: result });
  },

  // 清除搜索内容
  clearSearch() {
    this.setData({
      searchKeyword: '',
      searchResult: []
    });
  },

  // 使用搜索历史
  useSearchHistory(e) {
    const keyword = e.currentTarget.dataset.keyword;
    this.setData({ searchKeyword: keyword });
    this.performSearch(keyword);
  },

  // 清除搜索历史
  clearSearchHistory() {
    wx.showModal({
      title: '确认清除',
      content: '确定要清除所有搜索历史吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('search_history');
          this.setData({ searchHistory: [] });
        }
      }
    });
  },

  // 跳转到项目详情（搜索结果页）
  goToProjectDetail(e) {
    const projectId = e.currentTarget.dataset.id;
    const keyword = this.data.searchKeyword;

    // 保存搜索历史（如果不存在）
    if (keyword && !this.data.searchHistory.includes(keyword)) {
      let history = [...this.data.searchHistory];
      history.unshift(keyword); // 添加到历史记录开头

      // 限制历史记录数量
      if (history.length > 10) {
        history = history.slice(0, 10);
      }

      this.setData({ searchHistory: history });
      wx.setStorageSync('search_history', history);
    }

    // 跳转到详情页
    const project = this.data.projectList.find(p => p.id === projectId); // 从原始 projectList 中查找
    if (project) {
      wx.setStorageSync('current_project', project);
      wx.navigateTo({
        url: `/pages/manage/index/project_detail?id=${projectId}`
      });
    } else {
      wx.showToast({
        title: '项目数据不存在',
        icon: 'none'
      });
    }
  },

  // 通知功能
  onNotice() {
    wx.navigateTo({
      url: '/pages/manage/notice/notice'
    });
  },

  // 状态卡片点击
  goToProjectList(e) {
    const status = e.currentTarget.dataset.status;
    this.setData({ currentFilter: status }, () => {
      this.updateDisplayedProjectList(); // 更新显示的项目列表
    });
  },

  // 阻止冒泡
  stopPropagation() {
    // 阻止事件冒泡到父元素
  }
});