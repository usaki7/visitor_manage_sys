// pages/manage/safety/SGDetail.js
Page({
  /**
   * 页面的初始数据
   */
  data: {
    // 核心参数：当前安全须知类型（从主页传递，如RI/RS/CS/SH18）
    currentType: null,
    // 安全须知列表（原始数据）
    guidelines: [],
    // 筛选后的列表（用于渲染）
    filteredGuidelines: [],
    // 统计数据
    stats: {
      total: 0,       // 总数
      active: 0,      // 生效中
      draft: 0,       // 草稿
      inactive: 0     // 已下架
    },
    // 项目筛选相关
    projectOptions: ['所有项目'],  // 项目下拉选项
    selectedProjectIndex: 0,        // 当前选中的项目索引
    // 加载状态
    loading: true,
    // 错误信息（空表示无错误）
    error: null
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    console.log('安全须知详情页加载，接收参数:', options);
    
    // 从URL参数中获取type（主页跳转时传递）
    const { type } = options;
    
    if (type) {
      // 解码URL编码的类型（防止特殊字符问题）
      const decodedType = decodeURIComponent(type);
      this.setData({ 
        currentType: decodedType,
        // 重置页面标题为当前类型（如"RI安全须知"）
        pageTitle: `${decodedType}安全须知`
      }, () => {
        console.log(`当前筛选类型: ${decodedType}`);
        // 加载该类型的安全须知数据
        this.loadGuidelinesByType(decodedType);
      });
    } else {
      // 未获取到type参数的错误处理
      this.setData({
        loading: false,
        error: '未指定安全须知类型，请返回重试'
      });
      console.error('加载失败：URL中缺少type参数');
    }
  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    // 如果页面从编辑页返回，刷新数据
    if (this.data.currentType && this.data.shouldRefresh) {
      this.loadGuidelinesByType(this.data.currentType);
      this.setData({ shouldRefresh: false });
    }
  },

  /**
   * 按类型加载安全须知数据
   * @param {string} type - 安全须知类型（如RI/RS）
   */
  loadGuidelinesByType(type) {
    this.setData({ loading: true });
    console.log(`开始加载类型为[${type}]的安全须知数据`);

    // 1. 检查登录状态（获取token）
    const token = wx.getStorageSync('token');
    if (!token) {
      this.setData({
        loading: false,
        error: '登录状态已过期，请重新登录'
      });
      console.error('加载失败：本地无有效token');
      return;
    }

    // 2. 调用后端接口（按type筛选）
    wx.request({
      url: `http://localhost:8000/api/safety-guidelines/?type=${encodeURIComponent(type)}`,
      method: 'GET',
      header: {
        'content-type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      success: (res) => {
        console.log('接口响应状态码:', res.statusCode);
        console.log('接口返回数据:', res.data);

        // 3. 处理HTTP状态码错误
        if (res.statusCode !== 200) {
          this.setData({
            loading: false,
            error: `请求失败 (${res.statusCode})，请稍后重试`
          });
          return;
        }

        // 4. 处理业务逻辑错误（后端返回的code）
        if (res.data.code !== 200) {
          this.setData({
            loading: false,
            error: res.data.message || '获取安全须知失败'
          });
          return;
        }

        // 5. 验证数据格式（确保是数组）
        const guidelines = Array.isArray(res.data.data) ? res.data.data : [];
        
        // 6. 处理空数据场景
        if (guidelines.length === 0) {
          this.setData({
            guidelines: [],
            filteredGuidelines: [],
            stats: { total: 0, active: 0, draft: 0, inactive: 0 },
            projectOptions: ['所有项目'],
            loading: false,
            error: `暂无【${type}】类型的安全须知`
          });
          return;
        }

        // 7. 处理数据（格式化日期、状态文本）
        const processedGuidelines = guidelines.map(item => ({
          ...item,
          // 格式化创建时间为YYYY-MM-DD
          create_time: this.formatDate(item.create_time),
          // 状态中文显示（匹配后端STATUS_CHOICES）
          status_text: this.getStatusText(item.status)
        }));

        // 8. 计算统计数据
        const stats = this.calculateStats(processedGuidelines);

        // 9. 提取项目列表（用于筛选）
        const projectNames = [...new Set(processedGuidelines.map(item => item.project_name))];
        const projectOptions = ['所有项目', ...projectNames];

        // 10. 更新页面数据
        this.setData({
          guidelines: processedGuidelines,
          filteredGuidelines: processedGuidelines,
          stats,
          projectOptions,
          loading: false,
          error: null
        });
        console.log(`数据加载完成：共${processedGuidelines.length}条记录`);
      },
      fail: (err) => {
        // 网络错误处理
        this.setData({
          loading: false,
          error: '网络连接失败，请检查网络后重试'
        });
        console.error('接口请求失败:', err);
      }
    });
  },

  /**
   * 计算统计数据
   * @param {Array} guidelines - 安全须知列表
   * @returns {Object} 统计结果
   */
  calculateStats(guidelines) {
    return {
      total: guidelines.length,
      active: guidelines.filter(item => item.status === 'active').length,
      draft: guidelines.filter(item => item.status === 'draft').length,
      inactive: guidelines.filter(item => item.status === 'inactive').length
    };
  },

  /**
   * 格式化日期为YYYY-MM-DD
   * @param {string} dateString - 原始日期字符串
   * @returns {string} 格式化后的日期
   */
  formatDate(dateString) {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      return `${date.getFullYear()}-${
        (date.getMonth() + 1).toString().padStart(2, '0')
      }-${
        date.getDate().toString().padStart(2, '0')
      }`;
    } catch (e) {
      console.error('日期格式化失败:', e);
      return dateString; // 格式化失败时返回原始字符串
    }
  },

  /**
   * 获取状态中文文本
   * @param {string} status - 状态英文标识（active/draft/inactive）
   * @returns {string} 中文状态文本
   */
  getStatusText(status) {
    const statusMap = {
      'active': '生效中',
      'draft': '草稿',
      'inactive': '已下架'
    };
    return statusMap[status] || status;
  },

  /**
   * 项目筛选变化事件
   * @param {Object} e - 事件对象
   */
  onProjectChange(e) {
    const selectedIndex = e.detail.value;
    this.setData({ selectedProjectIndex: selectedIndex }, () => {
      this.filterGuidelines();
    });
  },

  /**
   * 筛选安全须知列表（按项目）
   */
  filterGuidelines() {
    const { guidelines, projectOptions, selectedProjectIndex } = this.data;
    const selectedProject = selectedProjectIndex > 0 
      ? projectOptions[selectedProjectIndex] 
      : null;

    // 执行筛选
    const filtered = guidelines.filter(item => {
      // 不筛选项目或项目匹配
      return !selectedProject || item.project_name === selectedProject;
    });

    this.setData({ filteredGuidelines: filtered });
    console.log(`筛选完成：显示${filtered.length}条记录`);
  },

  /**
   * 跳转到单条安全须知详情页
   * @param {Object} e - 事件对象（包含安全须知ID）
   */
  navigateToSingleDetail(e) {
    const { id } = e.currentTarget.dataset;
    if (!id) {
      wx.showToast({ title: '未找到安全须知ID', icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/manage/safety/content?id=${id}`
    });
  },

  /**
   * 跳转到编辑页面
   * @param {Object} e - 事件对象（包含安全须知ID）
   */
  navigateToEdit(e) {
    const { id } = e.currentTarget.dataset;
    const { currentType } = this.data;
    
    if (!id || !currentType) {
      wx.showToast({ title: '参数不完整', icon: 'none' });
      return;
    }
    
    wx.navigateTo({
      url: `/pages/manage/safety/guideline-edit?id=${id}&type=${encodeURIComponent(currentType)}`
    });
  },


  /**
   * 跳转到添加安全须知页面
   */
  navigateToAdd() {
    const { currentType } = this.data;
    if (!currentType) {
      wx.showToast({ title: '类型参数缺失', icon: 'none' });
      return;
    }
    wx.navigateTo({
      url: `/pages/manage/safety/createSI?type=${encodeURIComponent(currentType)}`
    });
  },

  /**
   * 重新加载数据
   */
  reloadData() {
    const { currentType } = this.data;
    if (currentType) {
      this.loadGuidelinesByType(currentType);
    }
  },

  /**
   * 返回上一页
   */
  navigateBack() {
    wx.navigateBack({ delta: 1 });
  },

    /**
   * 阻止事件冒泡（添加安全判断）
   * @param {Object} e - 事件对象（可能为undefined）
   */
  stopPropagation(e) {
    // 只在事件对象存在且有stopPropagation方法时调用
    if (e && typeof e.stopPropagation === 'function') {
      e.stopPropagation();
    }
  }
});
