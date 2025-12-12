Page({
  data: {
    detail: {}, // 分包商详情数据（仅来自列表页传递）
    operationRecords: [], // 操作记录
    subcontractorId: null // 当前分包商ID
  },

  onLoad(options) {
    const { id, item: itemStr } = options;
    this.setData({ subcontractorId: id });

    // 1. 解析列表页传递的本地数据
    if (itemStr) {
      try {
        const item = JSON.parse(decodeURIComponent(itemStr));
        this.setData({ detail: item });
      } catch (e) {
        console.error('解析数据失败，请返回列表页重新进入', e);
        wx.showToast({ title: '数据加载失败', icon: 'none' });
        setTimeout(() => wx.navigateBack(), 1500);
      }
    } else {
      console.error('未获取到分包商数据，请从列表页进入');
      wx.showToast({ title: '请从列表页进入', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 1500);
    }

    // 加载操作记录
    this.loadOperationRecords();
  },

  // 加载操作记录（请求新接口）
  loadOperationRecords() {
    const id = this.data.subcontractorId;
    const token = wx.getStorageSync('token');
    
    wx.request({
      url: `http://localhost:8000/subcontractors/${id}/records/`,
      method: 'GET',
      header: { 'Authorization': 'Bearer ' + token },
      success: (res) => {
        if (res.data.code === 200) {
          console.log(res.data)
          this.setData({ operationRecords: res.data.data });
        } else {
          wx.showToast({ title: res.data.msg || '操作记录加载失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络错误，无法加载操作记录', icon: 'none' });
      }
    });
  },

  // 返回上一页
  navigateBack() {
    wx.navigateBack();
  },

  // 跳转到编辑页
  navigateToEdit() {
    const subcontractor = this.data.detail;
    console.log(subcontractor)
    wx.navigateTo({
    url: `/pages/manage/subcontractor/edit?data=${encodeURIComponent(JSON.stringify(subcontractor))}`
    });
  },

  // 重置密码（适配通用接口）
  resetPassword() {
    const id = this.data.subcontractorId;
    wx.showModal({
      title: '确认重置',
      content: '确定要重置该分包商的密码吗？重置后密码为123456',
      success: (res) => res.confirm && this.doResetPassword(id)
    });
  },

  // 执行密码重置（调用通用管理接口）
  doResetPassword(id) {
    const token = wx.getStorageSync('token');
    wx.showLoading({ title: '重置中...' });
    
    wx.request({
      url: `http://localhost:8000/subcontractors/${id}/manage/`, // 通用接口URL
      method: 'PATCH',
      header: { 
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      data: {
        action: 'reset_password' // 明确操作类型
      },
      success: (res) => {
        if (res.data.code === 200) {
          wx.showToast({ title: '重置成功', icon: 'success' });
          this.loadOperationRecords(); // 刷新操作记录
        } else {
          wx.showToast({ title: res.data.msg || '重置失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络错误，重置失败', icon: 'none' });
      },
      complete: () => {
        wx.hideLoading();
      }
    });
  },

  // 切换账号状态（禁用/启用）
  toggleStatus() {
    const { detail } = this.data;
    const newStatus = detail.status === 1 ? 0 : 1;
    const actionText = newStatus === 1 ? '启用' : '禁用';
    
    wx.showModal({
      title: `确认${actionText}`,
      content: `确定要${actionText}该分包商账号吗？`,
      success: (res) => res.confirm && this.doToggleStatus(newStatus)
    });
  },

  // 执行状态切换（调用通用管理接口）
  doToggleStatus(newStatus) {
    const id = this.data.subcontractorId;
    const token = wx.getStorageSync('token');
    wx.showLoading({ title: '操作中...' });
    
    wx.request({
      url: `http://localhost:8000/subcontractors/${id}/manage/`, // 通用接口URL
      method: 'PATCH',
      header: { 
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      data: {
        action: 'update_status', // 明确操作类型
        status: newStatus // 传递新状态
      },
      success: (res) => {
        if (res.data.code === 200) {
          wx.showToast({ title: '操作成功' });
          // 更新本地数据
          this.setData({ 'detail.status': newStatus });
          this.loadOperationRecords(); // 刷新操作记录
        } else {
          wx.showToast({ title: res.data.msg || '操作失败', icon: 'none' });
        }
      },
      fail: () => {
        wx.showToast({ title: '网络错误，操作失败', icon: 'none' });
      },
      complete: () => {
        wx.hideLoading();
      }
    });
  }
});