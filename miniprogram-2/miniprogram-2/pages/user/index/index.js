// 从本地缓存获取JWT token（登录时已存储）
const getToken = () => wx.getStorageSync('token') || '';

Page({
  data: {
    userInfo: {}, // 用户信息
    currentDate: '', // 当前日期
    isSignedToday: false, // 今日是否已签到
    guidelineList: [], // 安全须知列表（用户专属）
    readCount: 0, // 已阅读须知数量
    isAllGuidelineRead: false, // 是否所有须知都已阅读
    checkinLoading: false, // 签到按钮加载状态
    noGuidelineTip: false, // 无须知时的提示
    showPermissionTip: false, // 位置权限提示显示状态
    mapApiKey: '' // 腾讯地图API Key
  },

  onLoad() {
    // 页面加载时初始化数据
    this.initPageData();
    // 提前获取地图API Key（优化体验）
    this.fetchMapApiKey();
  },

  // 初始化页面所有数据（原有逻辑不变）
  async initPageData() {
    try {
      // 并行请求：提升加载效率（顺序不影响，用Promise.all）
      const [userRes, guidelineRes, signRes] = await Promise.all([
        this.getUserInfo(), // 获取用户信息（无/api/）
        this.getSafetyGuidelines(), // 获取安全须知（带/api/）
        this.checkTodaySignStatus() // 检查签到状态（带/api/）
      ]);

      // 处理用户信息
      if (userRes.success) {
        this.setData({ userInfo: userRes.data });
      }

      // 处理安全须知（判断是否有数据）
      if (guidelineRes.success) {
        const { guidelines, all_read } = guidelineRes.data;
        this.setData({
          guidelineList: guidelines,
          isAllGuidelineRead: all_read,
          readCount: guidelines.filter(item => item.isRead).length,
          noGuidelineTip: guidelines.length === 0 // 无须知时显示提示
        });
      }

      // 处理签到状态
      if (signRes.success) {
        this.setData({
          isSignedToday: signRes.data.is_signed,
          lastCheckinTime: signRes.data.last_checkin_time || ''
        });
      }

      // 设置当前日期
      this.setCurrentDate();

    } catch (err) {
      console.error('初始化失败：', err);
      wx.showToast({ title: '部分数据加载失败', icon: 'none' });
    }
  },

  // 1. 获取用户信息（后端路径：/user/info/，无/api/）
  getUserInfo() {
    return new Promise((resolve) => {
      wx.request({
        url: 'http://localhost:8000/user/info/', // 无/api/，匹配后端配置
        method: 'GET',
        header: {
          'Authorization': `Bearer ${getToken()}`,
          'Content-Type': 'application/json'
        },
        success: (res) => {
          if (res.statusCode === 200) {
            // 兼容后端两种响应格式：有code字段/无code字段
            const hasCode = res.data.code !== undefined;
            resolve({
              success: hasCode ? res.data.code === 200 : true,
              data: hasCode ? res.data.data : res.data
            });
          } else {
            resolve({ success: false, msg: '用户信息请求失败' });
          }
        },
        fail: (err) => {
          resolve({ success: false, msg: `网络错误：${err.errMsg}` });
        }
      });
    });
  },

  // 2. 设置当前日期（原有逻辑不变）
  setCurrentDate() {
    const date = new Date();
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const weekArr = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const week = weekArr[date.getDay()];
    this.setData({ currentDate: `${year}年${month}月${day}日 ${week}` });
  },

  // 3. 获取用户专属安全须知（原有逻辑不变）
  getSafetyGuidelines() {
    return new Promise((resolve) => {
      wx.request({
        url: 'http://localhost:8000/api/safety-guidelines/user-guidelines/', // 带/api/
        method: 'GET',
        header: { 'Authorization': `Bearer ${getToken()}` },
        success: (res) => {
          if (res.statusCode === 200) {
            const hasCode = res.data.code !== undefined;
            const rawData = hasCode ? res.data.data : res.data;

            // 格式化须知数据（适配后端返回结构，保留详情页所需字段）
            const formattedGuidelines = (rawData.guidelines || []).map(item => ({
              id: item.guideline?.id || item.id, // 兼容后端字段可能的差异
              title: item.guideline?.title || item.title,
              type: item.guideline?.type || item.type,
              typeDisplay: item.guideline?.type_display || item.type_display || '',
              // 保留content和attachments，供详情页使用
              content: (item.guideline?.clauses || item.clauses || []).map(cl => cl.content).join('\n\n'),
              attachments: item.guideline?.attachments || item.attachments || [],
              isRead: item.read_status === 'read',
              readStatus: item.read_status || 'unread',
              validUntil: item.valid_until_display || item.valid_until || '永久有效'
            }));

            resolve({
              success: hasCode ? res.data.code === 200 : true,
              data: {
                guidelines: formattedGuidelines,
                all_read: rawData.all_read !== undefined ? rawData.all_read : formattedGuidelines.every(item => item.isRead)
              }
            });
          } else {
            resolve({ success: false, msg: '安全须知请求失败' });
          }
        },
        fail: (err) => {
          resolve({ success: false, msg: `网络错误：${err.errMsg}` });
        }
      });
    });
  },

  // 4. 检查今日签到状态（原有逻辑不变）
  checkTodaySignStatus() {
    return new Promise((resolve) => {
      wx.request({
        url: 'http://localhost:8000/api/checkin/', // 带/api/
        method: 'GET',
        header: { 'Authorization': `Bearer ${getToken()}` },
        data: { date: new Date().toISOString().split('T')[0] }, // 今日日期（YYYY-MM-DD）
        success: (res) => {
          if (res.statusCode === 200) {
            const hasCode = res.data.code !== undefined;
            resolve({
              success: hasCode ? res.data.code === 200 : true,
              data: hasCode ? res.data.data : res.data
            });
          } else {
            resolve({ success: false, msg: '签到状态请求失败' });
          }
        },
        fail: (err) => {
          resolve({ success: false, msg: `网络错误：${err.errMsg}` });
        }
      });
    });
  },

  // 新增：获取腾讯地图API Key
  fetchMapApiKey() {
    wx.request({
      url: 'http://localhost:8000/api/common/get-map-key/',
      method: 'GET',
      header: { 'Authorization': `Bearer ${getToken()}` },
      success: (res) => {
        if (res.data.code === 200 && res.data.data.key) {
          this.setData({ mapApiKey: res.data.data.key });
        } else {
          console.error('获取地图API Key失败', res.data.msg);
          this.showToast('地图服务初始化失败，请稍后重试');
        }
      },
      fail: (err) => {
        console.error('获取地图API Key网络错误：', err);
        wx.showToast({ title: '地图服务初始化失败', icon: 'none' });
      }
    });
  },

  // 新增：检查并申请位置权限
  checkLocationPermission() {
    return new Promise((resolve, reject) => {
      wx.getSetting({
        success: (res) => {
          // 已授予位置权限
          if (res.authSetting['scope.userLocation']) {
            this.setData({ showPermissionTip: false });
            resolve(true);
          }
          // 未授予，申请权限
          else {
            wx.authorize({
              scope: 'scope.userLocation',
              success: () => {
                this.setData({ showPermissionTip: false });
                resolve(true);
              },
              fail: () => {
                // 申请失败，显示提示
                this.setData({ showPermissionTip: true });
                reject(new Error('位置权限未授予'));
              }
            });
          }
        },
        fail: (err) => {
          reject(err);
        }
      });
    });
  },

  // 新增：通过腾讯地图API获取位置信息
  getLocationInfo() {
    return new Promise((resolve, reject) => {
      const { mapApiKey } = this.data;
      if (!mapApiKey) {
        wx.showToast({ title: '地图Key未获取', icon: 'none' });
        reject(new Error('地图服务未初始化'));
        return;
      }

      // 1. 获取经纬度
      wx.getLocation({
        type: 'gcj02', // 腾讯地图兼容的坐标体系
        success: (locationRes) => {
          const { latitude, longitude } = locationRes;
          // 2. 逆地理编码获取详细地址
          wx.request({
            url: `https://apis.map.qq.com/ws/geocoder/v1/`,
            method: 'GET',
            data: {
              location: `${latitude},${longitude}`,
              key: mapApiKey,
              get_poi: 0 // 不获取POI，提升响应速度
            },
            success: (geoRes) => {
              if (geoRes.data.status === 0) {
                const address = geoRes.data.result.address || '未知地址';
                resolve({ latitude, longitude, address });
              } else {
                reject(new Error(`地址解析失败：${geoRes.data.message}`));
              }
            },
            fail: (err) => {
              reject(new Error(`获取地址失败：${err.errMsg}`));
            }
          });
        },
        fail: (err) => {
          reject(new Error(`定位失败：${err.errMsg}`));
        }
      });
    });
  },

  // 新增：前往设置页开启权限
  openSetting() {
    wx.openSetting({
      success: (res) => {
        // 用户开启权限后隐藏提示
        if (res.authSetting['scope.userLocation']) {
          this.setData({ showPermissionTip: false });
          wx.showToast({ title: '权限已开启', icon: 'none' });
        }
      }
    });
  },

  // 新增：跳转安全须知详情页（原有逻辑不变）
  gotoGuidelineDetail(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/user/index/guideline_detail?id=${id}`,
      fail: (err) => {
        console.error('跳转详情页失败：', err);
        wx.showToast({ title: '跳转失败', icon: 'none' });
      }
    });
  },

  // 5. 提交签到（核心修改：添加位置参数与权限校验）
  async handleCheckin() {
    // 原有基础校验逻辑不变
    if (this.data.isSignedToday) {
      wx.showToast({ title: '今日已签到', icon: 'none' });
      return;
    }
    if (!this.data.isAllGuidelineRead && !this.data.noGuidelineTip) {
      wx.showToast({ title: '请先阅读所有安全须知', icon: 'none' });
      return;
    }
    if (this.data.checkinLoading) return;

    try {
      this.setData({ checkinLoading: true });

      // 步骤1：检查位置权限
      await this.checkLocationPermission();

      // 步骤2：获取位置信息
      const { latitude, longitude, address } = await this.getLocationInfo();
      if (!latitude || !longitude) {
        throw new Error('无法获取有效位置信息');
      }

      // 步骤3：提交签到请求（补充位置参数）
      wx.request({
        url: 'http://localhost:8000/api/checkin/', // 带/api/
        method: 'POST',
        header: {
          'Authorization': `Bearer ${getToken()}`,
          'Content-Type': 'application/json'
        },
        data: {
          latitude: Number(latitude), // 确保数字类型
          longitude: Number(longitude),
          address: address.trim(), // 去除空格
          user_id: this.data.userInfo.id || '' // 可选：若后端需要显式用户ID
        },
        success: (res) => {
          if (res.statusCode === 200 || res.statusCode === 201) {
            const hasCode = res.data.code !== undefined;
            if (hasCode ? (res.data.code === 200 || res.data.code === 201) : true) {
              const signData = hasCode ? res.data.data : res.data;
              wx.showToast({ title: '签到成功！' });
              this.setData({
                isSignedToday: true,
                lastCheckinTime: signData.checkin_time || new Date().toLocaleString()
              });
            } else {
              wx.showToast({ title: res.data.message || '签到失败', icon: 'none' });
            }
          } else {
            wx.showToast({ title: `签到请求失败：${res.statusCode}`, icon: 'none' });
          }
        },
        fail: (err) => {
          console.error('签到失败：', err);
          wx.showToast({ title: '网络错误，签到失败', icon: 'none' });
        },
        complete: () => {
          this.setData({ checkinLoading: false });
        }
      });

    } catch (err) {
      console.error('签到流程异常：', err);
      wx.showToast({ title: err.message || '签到失败', icon: 'none' });
      this.setData({ checkinLoading: false });
    }
  },

  // 6. 跳转签到历史页面（原有逻辑不变）
  gotoHistory() {
    wx.redirectTo({
      url: '/pages/user/history/history',
      fail: (err) => {
        console.error('跳转历史失败：', err);
        wx.showToast({ title: '跳转失败', icon: 'none' });
      }
    });
  },

  // 7. 跳转个人中心（原有逻辑不变）
  gotoProfile() {
    wx.redirectTo({ url: '/pages/user/profile/profile' });
  }
});