// 从本地缓存获取JWT token
const getToken = () => wx.getStorageSync('token') || '';

Page({
  data: {
    guidelineId: '', // 当前须知ID
    guidelineInfo: {}, // 须知详情数据
    loading: false // 按钮加载状态
  },

  onLoad(options) {
    // 获取跳转携带的须知ID
    const { id } = options;
    if (!id) {
      wx.showToast({ title: '参数错误', icon: 'none' });
      wx.navigateBack();
      return;
    }
    this.setData({ guidelineId: id });
    // 加载须知详情
    this.fetchGuidelineDetail();
  },

  // 获取安全须知详情
  fetchGuidelineDetail() {
    wx.showLoading({ title: '加载中...', mask: true });
    wx.request({
      url: `http://localhost:8000/api/safety-guidelines/${this.data.guidelineId}/`,
      method: 'GET',
      header: { 'Authorization': `Bearer ${getToken()}` },
      success: (res) => {
        if (res.statusCode === 200) {
          const rawData = res.data.data || res.data;
          // 格式化详情数据
          this.setData({
            guidelineInfo: {
              id: rawData.id,
              title: rawData.title,
              typeDisplay: rawData.type_display || rawData.type,
              projectName: rawData.project_name,
              createDate: rawData.create_time,
              validUntil: rawData.valid_until_display || '永久有效',
              content: (rawData.clauses || []).map(cl => cl.content).join('\n\n'),
              attachments: rawData.attachments || [],
              isRead: rawData.read_status === 'read'
            }
          });
        } else {
          wx.showToast({ title: '加载失败', icon: 'none' });
          wx.navigateBack();
        }
      },
      fail: () => {
        wx.showToast({ title: '网络错误', icon: 'none' });
        wx.navigateBack();
      },
      complete: () => {
        wx.hideLoading();
      }
    });
  },

  // 确认阅读并返回主页
  confirmReadAndBack() {
    if (this.data.loading || this.data.guidelineInfo.isRead) return;

    this.setData({ loading: true });
    wx.request({
      url: `http://localhost:8000/api/safety-guidelines/${this.data.guidelineId}/mark-read/`,
      method: 'POST',
      header: {
        'Authorization': `Bearer ${getToken()}`,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        if (res.statusCode === 200) {
          const hasCode = res.data.code !== undefined;
          if (hasCode ? res.data.code === 200 : true) {
            wx.showToast({ title: '标记成功' });
            // 延迟跳转，确保用户看到提示
            setTimeout(() => {
              this.navigateBackAndRefresh();
            }, 1000);
          } else {
            wx.showToast({ title: res.data.message || '标记失败', icon: 'none' });
          }
        } else {
          wx.showToast({ title: '请求失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络错误', icon: 'none' });
      },
      complete: () => {
        this.setData({ loading: false });
      }
    });
  },

  // 跳转回主页并刷新数据
  navigateBackAndRefresh() {
    const pages = getCurrentPages();
    // 获取上一页（user/index）实例
    const prevPage = pages[pages.length - 2];
    if (prevPage) {
      // 调用上一页的初始化方法刷新数据
      prevPage.initPageData();
    }
    // 跳转回上一页
    wx.navigateBack({ delta: 1 });
  },

  // 下载附件
  downloadAttachment(e) {
    const { url, name } = e.currentTarget.dataset;
    if (!url) {
      wx.showToast({ title: '附件地址无效', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '下载中...' });
    wx.downloadFile({
      url,
      header: { 'Authorization': `Bearer ${getToken()}` },
      success: (res) => {
        if (res.statusCode === 200) {
          // 保存文件
          wx.saveFile({
            tempFilePath: res.tempFilePath,
            filePath: `${wx.env.USER_DATA_PATH}/${name}`,
            success: () => {
              wx.showToast({ title: '下载成功' });
              // 打开文件（可选）
              wx.openDocument({
                filePath: `${wx.env.USER_DATA_PATH}/${name}`,
                fail: () => wx.showToast({ title: '无法打开文件', icon: 'none' })
              });
            },
            fail: () => wx.showToast({ title: '保存失败', icon: 'none' })
          });
        } else {
          wx.showToast({ title: '下载失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络错误', icon: 'none' });
      },
      complete: () => {
        wx.hideLoading();
      }
    });
  },

  // 直接返回上一页
  navigateBack() {
    wx.navigateBack({ delta: 1 });
  }
});