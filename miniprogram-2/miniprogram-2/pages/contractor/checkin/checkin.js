// 引入地图选点插件（如需手动选点可保留，此处优先当前位置签到）
const chooseLocation = requirePlugin('chooseLocation');

Page({
  data: {
    // 标签切换
    currentTab: 0,

    // 签到核心数据（对接后端 CheckinRecord 模型）
    checkinStatus: '', // 空（未签到）、success（正常）、late（迟到）、invalid（无效）
    checkinTime: '',
    lateMinutes: 0,
    currentProjectName: '',
    checkingIn: false,
    userLat: '', // 用户签到纬度（GCJ02）
    userLng: '', // 用户签到经度（GCJ02）
    address: '', // 签到地址（逆地址解析结果）

    // 项目数据（从后端获取，关联 Project + ProjectTeamMember）
    projects: [], // 结构：[{id, name, location, lat, lng, ...}]
    selectedProjectIndex: null,
    showProjectSelectorFlag: false,

    // 时间与配置
    currentTime: '',
    mapApiKey: null, // 从后端获取的腾讯地图API Key

    // 签到记录（从后端获取）
    checkinRecords: [],
    filteredRecords: [],
    loadingRecords: false,

    // 筛选条件
    projectFilterOptions: [{ id: -1, name: '全部项目' }],
    projectFilterIndex: 0,
    monthFilterOptions: [],
    monthFilterIndex: 0,

    // 弹窗与提示
    showSuccessModal: false,
    successModalType: '', // 'normal' 正常 / 'late' 迟到
    showToast: false,
    toastMessage: ''
  },

  onLoad() {
    // 初始化流程：Key -> 权限 -> 时间 -> 项目 -> 签到状态 -> 筛选
    this.getMapApiKey();
    this.getLocationPermission();
    this.initTime();
    this.initMonthFilter();

    // 每分钟更新时间
    setInterval(() => this.updateCurrentTime(), 60000);
  },

  // ---------------------- 初始化核心方法（对接后端） ----------------------
  /**
   * 1. 从后端获取地图API Key（安全模式）
   */
  getMapApiKey() {
    wx.request({
      url: 'http://localhost:8000/api/common/get-map-key/',
      method: 'GET',
      header: this.getAuthHeader(),
      success: (res) => {
        if (res.data.code === 200 && res.data.data.key) {
          this.setData({ mapApiKey: res.data.data.key });
        } else {
          this.showToast(res.data.msg || '地图服务初始化失败');
        }
      },
      fail: () => this.showToast('获取地图配置失败，请重试')
    });
  },

  /**
   * 2. 申请位置权限（签到必需）
   */
  getLocationPermission() {
    wx.getSetting({
      success: (res) => {
        if (!res.authSetting['scope.userLocation']) {
          // 未授权，发起请求
          wx.authorize({
            scope: 'scope.userLocation',
            success: () => this.getUserLocation(), // 授权成功则获取位置
            fail: () => {
              wx.showModal({
                title: '位置权限必需',
                content: '请允许获取位置信息以完成签到',
                confirmText: '去设置',
                success: (modalRes) => {
                  if (modalRes.confirm) wx.openSetting();
                }
              });
            }
          });
        } else {
          // 已授权，直接获取位置
          this.getUserLocation();
        }
      }
    });
  },

  /**
   * 3. 获取用户当前经纬度（GCJ02坐标系，与腾讯地图一致）
   */
  getUserLocation() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          userLat: res.latitude.toFixed(6),
          userLng: res.longitude.toFixed(6)
        });
        // 可选：通过腾讯地图API解析地址（前端仅展示，后端以经纬度为准）
        this.getAddressByLocation(res.latitude, res.longitude);
      },
      fail: (err) => {
        console.error('获取位置失败：', err);
        this.showToast('位置获取失败，请检查定位服务');
      }
    });
  },

  /**
   * 4. 经纬度转地址（逆地址解析，可选，提升用户体验）
   */
  getAddressByLocation(lat, lng) {
    if (!this.data.mapApiKey) return;

    wx.request({
      url: 'http://localhost:8000/api/common/map/',
      method: 'POST',
      header: {
        ...this.getAuthHeader(),
        'Content-Type': 'application/json'
      },
      data: {
        action: 'reverse_geocoder',
        params: { lat, lng }
      },
      success: (res) => {
        if (res.data.code === 200 && res.data.data.result) {
          this.setData({
            address: res.data.data.result.address
          });
        }
      }
    });
  },

  /**
   * 5. 从后端获取用户可签到的项目（关联 ProjectTeamMember，仅 active 且 can_checkin=true 的项目）
   */
  initProjects() {
    this.setData({ loading: true });

    wx.request({
      url: 'http://localhost:8000/projects', // 后端新增接口：用户可签到项目
      method: 'GET',
      header: this.getAuthHeader(),
      success: (res) => {
        this.setData({ loading: false });

        if (res.data.code === 200 && res.data.data.length) {
          const projects = res.data.data;
          // 生成筛选选项（全部项目 + 可签到项目）
          const projectFilterOptions = [{ id: -1, name: '全部项目' }, ...projects];

          this.setData({
            projects,
            projectFilterOptions
          });

          // 若有项目，默认选中第一个（可选）
          if (projects.length > 0 && this.data.selectedProjectIndex === null) {
            this.setData({ selectedProjectIndex: 0 });
          }
        } else {
          this.showToast(res.data.msg || '暂无可签到的项目');
        }
      },
      fail: () => {
        this.setData({ loading: false });
        this.showToast('加载项目失败，请重试');
      }
    });
  },

  /**
   * 6. 从后端检查今日是否已签到
   */
  checkTodayCheckinStatus() {
    wx.request({
      url: 'http://localhost:8000/api/checkin/',
      method: 'GET',
      header: this.getAuthHeader(),
      success: (res) => {
        if (res.data.code === 200 && res.data.data.checkin_record) {
          const record = res.data.data.checkin_record;
          // 新增：安全处理 checkin_time（核心修复）
          let checkinTimeStr = ''; // 默认为空字符串
          if (typeof record.checkin_time === 'string') {
            // 兼容两种格式："YYYY-MM-DDTHH:MM:SS.xxx" 或 "YYYY-MM-DD HH:MM:SS"
            const timePart = record.checkin_time.includes('T') 
              ? record.checkin_time.split('T')[1]  // 有 T 则按 T 分割
              : record.checkin_time.split(' ')[1]; // 没有 T 则按空格分割
            // 去除毫秒部分（若有）
            checkinTimeStr = timePart ? timePart.split('.')[0] : '';
          }
  
          // 设置已签到状态（使用修复后的 checkinTimeStr）
          this.setData({
            checkinStatus: record.checkin_status === 'late' ? 'late' : 'success',
            checkinTime: checkinTimeStr, // 不再直接 split，用处理后的值
            lateMinutes: record.late_minutes || 0,
            currentProjectName: record.project?.name || '', // 新增：project 可能为 undefined，用可选链
            selectedProjectIndex: this.data.projects.findIndex(
              p => p.id === record.project?.id
            )
          });
        }
      },
      fail: () => {
        console.error('查询今日签到状态失败');
        // 失败不阻断流程，默认按未签到处理
      }
    });
  },

  // ---------------------- 原有方法改造（对接后端） ----------------------
  /**
   * 初始化时间（保留原有逻辑）
   */
  initTime() {
    this.updateCurrentTime();
    // 位置和Key准备就绪后，加载项目和签到状态
    Promise.all([
      new Promise(resolve => setTimeout(resolve, 500)), // 等待权限和Key加载
    ]).then(() => {
      this.initProjects();
      this.checkTodayCheckinStatus();
    });
  },

  /**
   * 更新当前时间（保留原有逻辑）
   */
  updateCurrentTime() {
    const now = new Date();
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const seconds = now.getSeconds().toString().padStart(2, '0');

    this.setData({
      currentTime: `${hours}:${minutes}:${seconds}`
    });
  },

  /**
   * 初始化月份筛选（保留原有逻辑）
   */
  initMonthFilter() {
    const options = [];
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    // 生成近6个月的选项
    for (let i = 0; i < 6; i++) {
      let month = currentMonth - i;
      let year = currentYear;

      if (month <= 0) {
        month += 12;
        year -= 1;
      }

      options.push(`${year}年${month}月`);
    }

    this.setData({
      monthFilterOptions: options,
      monthFilterIndex: 0
    });
  },

  /**
   * 加载签到记录（从后端获取，支持筛选）
   */
  loadCheckinRecords() {
    this.setData({ loadingRecords: true });

    // 获取筛选条件
    const { projectFilterIndex, monthFilterIndex, projectFilterOptions, monthFilterOptions } = this.data;
    const selectedProjectId = projectFilterOptions[projectFilterIndex].id;
    const [selectedYear, selectedMonth] = monthFilterOptions[monthFilterIndex].split('年').map(item => item.replace('月', ''));

    wx.request({
      url: 'http://localhost:8000/api/checkin/', // 后端新增接口：签到记录查询
      method: 'GET',
      header: this.getAuthHeader(),
      data: {
        project_id: selectedProjectId === -1 ? '' : selectedProjectId,
        year: selectedYear,
        month: selectedMonth
      },
      success: (res) => {
        this.setData({ loadingRecords: false });

        if (res.data.code === 200) {
          // 后端返回的记录需包含：id、date、month、day、weekday、projectId、projectName、checkinTime、status、lateMinutes
          console.log(res.data)
          const records = res.data.data.records.map(record => ({
            ...record,
            weekday: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][
              new Date(record.date).getDay()
            ] // 后端未返回时前端补充
          }));

          this.setData({
            checkinRecords: records,
            filteredRecords: records
          });
        } else {
          this.showToast(res.data.msg || '加载签到记录失败');
        }
      },
      fail: () => {
        this.setData({ loadingRecords: false });
        this.showToast('网络错误，加载记录失败');
      }
    });
  },

  /**
   * 筛选记录（保留原有逻辑，若后端支持筛选可移至后端）
   */
  filterRecords() {
    const { checkinRecords, projectFilterIndex, monthFilterIndex, projectFilterOptions, monthFilterOptions } = this.data;

    const selectedProjectId = projectFilterOptions[projectFilterIndex].id;
    const selectedMonth = monthFilterOptions[monthFilterIndex];
    const [selectedYear, selectedMonthNum] = selectedMonth.split('年').map(item => item.replace('月', ''));

    const filtered = checkinRecords.filter(record => {
      // 项目筛选
      if (selectedProjectId !== -1 && record.projectId !== selectedProjectId) {
        return false;
      }

      // 月份筛选
      if (record.month != selectedMonthNum || record.date.split('-')[0] != selectedYear) {
        return false;
      }

      return true;
    });

    this.setData({ filteredRecords: filtered });
  },

  /**
   * 执行签到（核心：对接后端签到接口，传递位置信息）
   */
  doCheckin() {
    const { selectedProjectIndex, projects, userLat, userLng, checkingIn } = this.data;

    // 前置校验
    if (checkingIn) return;
    if (selectedProjectIndex === null) {
      this.showToast('请先选择项目');
      return;
    }
    if (!userLat || !userLng) {
      this.showToast('获取位置失败，请重试');
      this.getLocationPermission(); // 重新申请位置权限
      return;
    }

    const selectedProject = projects[selectedProjectIndex];
    this.setData({ checkingIn: true });

    // 调用后端签到接口（核心：传递经纬度，后端验证范围）
    wx.request({
      url: 'http://localhost:8000/api/checkin/', // 后端新增接口：执行签到
      method: 'POST',
      header: {
        ...this.getAuthHeader(),
        'Content-Type': 'application/json'
      },
      data: {
        project_id: selectedProject.id,
        user_lat: userLat,
        user_lng: userLng,
        address: this.data.address || '' // 可选：前端解析的地址
      },
      success: (res) => {
        this.setData({ checkingIn: false });
  
        if (res.data.code === 200) {
          const record = res.data.data.checkin_record;
          // 新增：安全处理 checkin_time（核心修复）
          let checkinTimeStr = '';
          if (typeof record.checkin_time === 'string') {
            const timePart = record.checkin_time.includes('T') 
              ? record.checkin_time.split('T')[1]
              : record.checkin_time.split(' ')[1];
            checkinTimeStr = timePart ? timePart.split('.')[0] : '';
          }
  
          // 更新状态（使用修复后的 checkinTimeStr）
          this.setData({
            checkinStatus: record.checkin_status === 'late' ? 'late' : 'success',
            checkinTime: checkinTimeStr, // 修复后的时间字符串
            lateMinutes: record.late_minutes || 0,
            currentProjectName: selectedProject.name,
            showProjectSelectorFlag: false,
            showSuccessModal: true,
            successModalType: record.checkin_status === 'late' ? 'late' : 'normal'
          });

          // 刷新签到记录
          this.loadCheckinRecords();
        } else if (res.data.code === 400) {
          // 后端验证失败（如已签到、超出范围）
          this.showToast(res.data.msg || '签到失败');
        } else if (res.data.code === 403) {
          // 权限不足（如非项目成员）
          this.showToast('您无权限签到该项目');
        } else {
          this.showToast('签到失败，请重试');
        }
      },
      fail: () => {
        this.setData({ checkingIn: false });
        this.showToast('网络错误，签到失败');
      }
    });
  },

  // ---------------------- 保留原有交互方法 ----------------------
  switchTab(e) {
    const tab = parseInt(e.currentTarget.dataset.tab);
    this.setData({ currentTab: tab });

    if (tab === 1 && this.data.checkinRecords.length === 0) {
      this.loadCheckinRecords();
    }
  },

  onProjectChange(e) {
    this.setData({ selectedProjectIndex: e.detail.value });
  },

  onProjectFilterChange(e) {
    this.setData({ projectFilterIndex: e.detail.value }, () => {
      this.loadCheckinRecords(); // 筛选变化时重新加载后端数据（更准确）
    });
  },

  onMonthFilterChange(e) {
    this.setData({ monthFilterIndex: e.detail.value }, () => {
      this.loadCheckinRecords(); // 筛选变化时重新加载后端数据（更准确）
    });
  },

  showProjectSelector() {
    // 显示前确保已获取位置
    if (!this.data.userLat) {
      this.getLocationPermission();
    }
    this.setData({ showProjectSelectorFlag: true });
  },

  hideProjectSelector() {
    this.setData({ showProjectSelectorFlag: false, selectedProjectIndex: null });
  },

  hideSuccessModal() {
    this.setData({ showSuccessModal: false });
  },

  stopPropagation(e) {
    e.stopPropagation();
  },

  navBack() {
    wx.navigateBack();
  },

  // ---------------------- 新增工具方法 ----------------------
  /**
   * 获取认证头（JWT Token）
   */
  getAuthHeader() {
    const token = wx.getStorageSync('token');
    return token ? { 'Authorization': `Bearer ${token}` } : {};
  },

  /**
   * 显示轻提示
   */
  showToast(message) {
    this.setData({
      toastMessage: message,
      showToast: true
    });
    setTimeout(() => {
      this.setData({ showToast: false });
    }, 3000);
  }
});