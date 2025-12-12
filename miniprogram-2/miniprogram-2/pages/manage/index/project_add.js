// 引入地图选点插件
const chooseLocation = requirePlugin('chooseLocation');

Page({
  data: {
    // 表单数据（删除 checkin_late_time 字段）
    formData: {
      name: '',         // 项目名称（必填）
      code: '',         // 项目编号（必填）
      subcontractor: null,       // 分包商公司ID（必填）
      subcontractor_leader: null, // 分包商负责人ID（可选）
      start_date: '',   // 起始日期（必填）
      end_date: '',     // 结束日期（可选）
      checkin_location: '', // 签到位置文本（可选）
      lat: null,        // 纬度（与后端 lat 对应）
      lng: null,        // 经度（与后端 lng 对应）
      // ---------------------- 仅保留两个核心时间字段 ----------------------
      checkin_start_time: '',  // 签到开始时间（必填，如 "08:30"）
      checkin_end_time: ''     // 签到截止时间（必填，如 "09:30"）
    },
    // 选择器数据（保持不变）
    companyList: [],             // 分包商公司列表
    leaderList: [],              // 分包商负责人列表
    selectedCompanyIndex: null,  // 当前选中的公司索引
    selectedLeaderIndex: null,   // 当前选中的负责人索引
    minStartDate: '',            // 最小起始日期（今天）
    // 状态控制（保持不变）
    showToast: false,
    toastMessage: '',
    toastAnimation: null,
    loading: false,
    canSubmit: false,
    showSuccess: false,
    currentProjectId: null,      // 创建成功后的项目ID
    mapApiKey: null              // 地图API Key
  },

  onLoad() {
    // 初始化最小起始日期为当天（保持不变）
    const today = this.formatDate(new Date());
    this.setData({
      minStartDate: today,
      toastAnimation: wx.createAnimation({
        duration: 300,
        timingFunction: 'ease'
      })
    });

    // 加载分包商公司列表 + 获取地图API Key（保持不变）
    this.loadCompanyList();
    this.getMapApiKey();
  },

  // 从后端获取地图API Key（保持不变）
  getMapApiKey() {
    wx.request({
      url: 'http://localhost:8000/api/common/get-map-key/',
      method: 'GET',
      header: this.getAuthHeader(),
      success: (res) => {
        if (res.data.code === 200 && res.data.data.key) {
          this.setData({ mapApiKey: res.data.data.key });
        } else {
          console.error('获取地图API Key失败', res.data.msg);
          this.showToast('地图服务初始化失败，请稍后重试');
        }
      },
      fail: (err) => {
        console.error('获取地图API Key请求失败', err);
        this.showToast('地图服务初始化失败，请检查网络');
      }
    });
  },

  // 页面显示时处理地图选点结果（保持不变）
  onShow() {
    const location = chooseLocation.getLocation();
    if (location) {
      console.log('地图插件返回结果：', location);
      const fullAddress = `${location.name || '未知地点'}（${location.province}${location.city}${location.district}${location.address || ''}）`;
      const { latitude, longitude } = location;
      
      this.setData({
        'formData.checkin_location': fullAddress,
        'formData.lat': latitude,
        'formData.lng': longitude
      }, this.validateForm);
    }
  },

  // 页面卸载时清空地图插件缓存（保持不变）
  onUnload() {
    chooseLocation.setLocation(null);
  },

  // 格式化日期为 yyyy-mm-dd（保持不变）
  formatDate(date) {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  },

  // 加载分包商公司列表（保持不变）
  loadCompanyList() {
    this.setData({ loading: true });

    wx.request({
      url: 'http://localhost:8000/companies/',
      method: 'GET',
      header: this.getAuthHeader(),
      success: (res) => {
        this.setData({ loading: false });
        
        if (res.data.code === 200 && res.data.data.length) {
          this.setData({
            companyList: res.data.data,
            selectedCompanyIndex: null,
            formData: { ...this.data.formData, subcontractor: null }
          });
        } else {
          this.showToast(res.data.message || '未获取到公司数据');
        }
      },
      fail: (err) => {
        this.setData({ loading: false });
        console.error('加载公司列表失败', err);
        this.showToast('加载公司列表失败，请重试');
      }
    });
  },

  // 加载指定公司的负责人列表（保持不变）
  loadLeaderList(companyId) {
    if (!companyId) return;

    this.setData({ loading: true });

    wx.request({
      url: 'http://localhost:8000/subcontractors/',
      method: 'GET',
      header: this.getAuthHeader(),
      success: (res) => {
        this.setData({ loading: false });

        if (res.data.code === 200) {
          const leaders = res.data.data.filter(
            user => user.role === 3 && user.company.id === companyId
          );

          this.setData({
            leaderList: leaders,
            selectedLeaderIndex: null,
            formData: { ...this.data.formData, subcontractor_leader: null }
          });
        } else {
          this.showToast(res.data.message || '未获取到负责人数据');
        }
      },
      fail: (err) => {
        this.setData({ loading: false });
        console.error('加载负责人列表失败', err);
        this.showToast('加载负责人列表失败，请重试');
      }
    });
  },

  // 输入框变化事件（保持不变）
  onInputChange(e) {
    const { field } = e.currentTarget.dataset;
    const value = e.detail.value.trim();
    
    this.setData({
      [`formData.${field}`]: value
    }, this.validateForm);
  },

  // 时间选择器事件处理（保持不变，通用适配两个时间字段）
  onTimeChange(e) {
    const { field } = e.currentTarget.dataset;
    const timeValue = e.detail.value; // 格式："HH:MM"
    
    this.setData({
      [`formData.${field}`]: timeValue
    }, () => {
      // 验证时间逻辑时显示错误提示
      this.validateForm(true);
    });
  },

  // 公司选择变化（保持不变）
  onCompanyChange(e) {
    const index = e.detail.value;
    const company = this.data.companyList[index];
    
    this.setData({
      selectedCompanyIndex: index,
      formData: { ...this.data.formData, subcontractor: company.id }
    }, () => {
      this.loadLeaderList(company.id);
      this.validateForm();
    });
  },

  // 负责人选择变化（保持不变）
  onLeaderChange(e) {
    const index = e.detail.value;
    const leader = this.data.leaderList[index];
    
    this.setData({
      selectedLeaderIndex: index,
      formData: { ...this.data.formData, subcontractor_leader: leader.id }
    }, this.validateForm);
  },

  // 日期选择变化（保持不变）
  onDateChange(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({
      [`formData.${field}`]: e.detail.value
    }, this.validateForm);
  },

  // 自动生成项目编号（保持不变）
  generateProjectCode() {
    const year = new Date().getFullYear();
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    const code = `XM${year}${randomNum}`;
    
    this.setData({ 'formData.code': code }, this.validateForm);
    this.showToast('项目编号已生成');
  },

  // 选择位置（保持不变）
  selectLocation() {
    if (!this.data.mapApiKey) {
      this.showToast('地图服务初始化中，请稍后再试');
      return;
    }

    wx.showActionSheet({
      itemList: ['使用当前位置', '从地图选择'],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.getLocation();
        } else if (res.tapIndex === 1) {
          this.chooseLocation();
        }
      },
      fail: (err) => {
        console.log('用户取消选择', err);
      }
    });
  },

  // 获取当前位置（保持不变）
  getLocation() {
    this.setData({ loading: true });
    
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        const locationText = `当前位置：(${res.latitude.toFixed(6)}, ${res.longitude.toFixed(6)})`;
        const { latitude, longitude } = res;
        
        this.setData({
          'formData.checkin_location': locationText,
          'formData.lat': latitude,
          'formData.lng': longitude
        }, () => {
          this.validateForm();
          this.setData({ loading: false });
          this.showToast('位置获取成功');
        });
      },
      fail: (err) => {
        this.setData({ loading: false });
        console.error('获取位置失败：', err);
        this.showToast('请允许位置权限或手动输入');
      }
    });
  },

  // 从地图选择（保持不变）
  chooseLocation() {
    if (!this.data.mapApiKey) {
      this.showToast('地图服务初始化失败，请重试');
      return;
    }

    let latitude = 39.9042;
    let longitude = 116.4074;

    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        latitude = res.latitude;
        longitude = res.longitude;
      },
      complete: () => {
        const pluginParams = {
          latitude: latitude,
          longitude: longitude,
          keyword: '工地',
          key: this.data.mapApiKey,
          referer: 'wx8ebe2896e659a797'
        };

        const queryString = Object.keys(pluginParams)
          .map(key => `${key}=${encodeURIComponent(pluginParams[key])}`)
          .join('&');

        wx.navigateTo({
          url: `plugin://chooseLocation/index?${queryString}`,
          fail: (err) => {
            console.error('地图插件调用失败：', err);
            this.showToast('地图选择失败，请重试');
          }
        });
      }
    });
  },

  // ---------------------- 优化：表单验证（删除迟到时间相关校验） ----------------------
  validateForm(showTimeError = false) {
    const { 
      name, code, subcontractor, start_date,
      checkin_start_time, checkin_end_time  // 仅保留两个时间字段
    } = this.data.formData;

    // 1. 基础必填项验证（原有逻辑不变）
    const basicValid = !!name && !!code && subcontractor !== null && !!start_date;

    // 2. 简化：仅验证两个时间字段必填
    const timeFieldsFilled = !!checkin_start_time && !!checkin_end_time;

    // 3. 简化：时间逻辑验证（仅需 开始时间 < 截止时间）
    let timeLogicValid = true;
    if (timeFieldsFilled) {
      // 将时间转换为分钟数（便于比较）
      const parseTimeToMinutes = (timeStr) => {
        const [hour, minute] = timeStr.split(':').map(Number);
        return hour * 60 + minute;
      };

      const startMins = parseTimeToMinutes(checkin_start_time);
      const endMins = parseTimeToMinutes(checkin_end_time);

      // 仅验证：开始时间 < 截止时间
      timeLogicValid = startMins < endMins;
    }

    // 4. 错误提示调整（删除迟到时间相关文案）
    if (showTimeError && timeFieldsFilled && !timeLogicValid) {
      this.showToast('时间逻辑错误：开始时间需早于截止时间');
    }

    // 5. 总验证结果（基础必填 + 两个时间字段必填 + 时间逻辑正确）
    const isValid = basicValid && timeFieldsFilled && timeLogicValid;
    this.setData({ canSubmit: isValid });
    return isValid;
  },

  // ---------------------- 优化：提交表单（删除迟到时间参数） ----------------------
  onSubmit(e) {
    if (!this.validateForm(true)) return;
    
    this.setData({ loading: true });

    // 构造提交参数（删除 checkin_late_time 字段）
    const params = {
      name: this.data.formData.name,
      code: this.data.formData.code,
      subcontractor: this.data.formData.subcontractor,
      subcontractor_leader: this.data.formData.subcontractor_leader,
      start_date: this.data.formData.start_date,
      end_date: this.data.formData.end_date || '',
      checkin_location: this.data.formData.checkin_location || '',
      lat: this.data.formData.lat,
      lng: this.data.formData.lng,
      // ---------------------- 仅传递两个核心时间参数 ----------------------
      checkin_start_time: this.data.formData.checkin_start_time,  // 如 "08:30"
      checkin_end_time: this.data.formData.checkin_end_time       // 如 "09:30"
    };

    wx.request({
      url: 'http://localhost:8000/api/projects/',
      method: 'POST',
      header: {
        ...this.getAuthHeader(),
        'Content-Type': 'application/json'
      },
      data: params,
      success: (res) => {
        this.setData({ loading: false });
        
        if (res.data.code === 201) {
          this.setData({ showSuccess: true, currentProjectId: res.data.data.id });
        } else if (res.data.code === 403) {
          this.showToast('权限不足，只有项目经理可创建项目');
        } else if (res.data.code === 400) {
          this.showToast(res.data.msg || '参数错误，请检查输入');
        } else {
          this.showToast(res.data.msg || '创建失败，请重试');
        }
      },
      fail: (err) => {
        this.setData({ loading: false });
        console.error('创建项目请求失败', err);
        this.showToast('网络错误，创建失败');
      }
    });
  },

  // 取消操作（保持不变）
  onCancel() {
    wx.showModal({
      title: '提示',
      content: '确定要放弃创建项目吗？',
      cancelText: '继续编辑',
      confirmText: '放弃',
      success: (res) => {
        if (res.confirm) wx.navigateBack();
      }
    });
  },

  // 显示提示消息（保持不变）
  showToast(message) {
    const animation = this.data.toastAnimation;
  
    if (animation && typeof animation.stop === 'function') animation.stop();

    if (animation && typeof animation.opacity === 'function') {
      this.setData({
        toastMessage: message,
        showToast: true,
        toastAnimation: animation.opacity(1).step()
      });

      setTimeout(() => {
        this.setData({
          toastAnimation: animation.opacity(0).step(),
          showToast: false
        });
      }, 3000);
    } else {
      this.setData({ toastMessage: message, showToast: true });
      setTimeout(() => this.setData({ showToast: false }), 3000);
    }
  },

  // 获取认证头（保持不变）
  getAuthHeader() {
    const token = wx.getStorageSync('token');
    return token ? { 'Authorization': `Bearer ${token}` } : {};
  },

  // 关闭成功弹窗（保持不变）
  onCloseSuccessModal() {
    this.setData({ showSuccess: false });
    wx.navigateBack();
  },

  // 继续创建新项目（删除迟到时间字段重置）
  onContinueCreate() {
    this.setData({ 
      showSuccess: false,
      formData: {
        name: '',
        code: '',
        start_date: '',
        end_date: '',
        checkin_location: '',
        lat: null,
        lng: null,
        // ---------------------- 仅重置两个核心时间字段 ----------------------
        checkin_start_time: '',
        checkin_end_time: ''
      },
      selectedCompanyIndex: null,
      selectedLeaderIndex: null
    });
    this.generateProjectCode();
  },
  
});