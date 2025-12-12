Page({
  data: {
    subcontractors: [], // 存储所有原始分包商数据
    searchKeyword: '',
    filteredSubcontractors: [], // 存储当前需要显示的分包商数据（过滤后的或全部）
  },

  onLoad() {
    this.loadSubcontractors();
  },

  // 加载分包商列表
  loadSubcontractors() {
    wx.showLoading({ title: '加载中...' });
    wx.request({
      url: 'http://localhost:8000/subcontractors/', // 替换为你的API地址
      method: 'GET',
      header: {
        'Authorization': 'Bearer ' + wx.getStorageSync('token') // 携带登录凭证
      },
      success: (res) => {
        const allData = res.data.data || [];
        console.log(res.data);
        this.setData({
          subcontractors: allData, // 存储所有原始数据
          filteredSubcontractors: allData // 初始显示所有数据
        });
      },
      fail: (err) => {
        wx.showToast({ title: '加载失败', icon: 'none' });
        console.error('加载失败:', err);
      },
      complete: () => {
        wx.hideLoading();
      }
    });
  },

  // 搜索输入
  onSearchInput(e) {
    const keyword = e.detail.value.trim();
    this.setData({ searchKeyword: keyword });
    this.filterSubcontractors(); // 输入时实时过滤
  },

  // 核心过滤逻辑
  filterSubcontractors() {
    const { subcontractors, searchKeyword } = this.data;
    if (!searchKeyword) {
      this.setData({ filteredSubcontractors: subcontractors }); // 无关键词时显示全部
      return;
    }
    // 过滤逻辑：匹配用户名或手机号（不区分大小写）
    const lowerCaseKeyword = searchKeyword.toLowerCase();
    const filtered = subcontractors.filter(item => {
      const username = (item.username || '').toLowerCase();
      const phone = (item.phone || '').toLowerCase();
      // 您可以根据需要添加更多搜索条件，例如公司名称
      const companyName = (item.company && item.company.company_name || '').toLowerCase();
      return username.includes(lowerCaseKeyword) || phone.includes(lowerCaseKeyword) || companyName.includes(lowerCaseKeyword);
    });
    this.setData({ filteredSubcontractors: filtered }); // 更新过滤结果
  },

  // 搜索按钮点击事件
  onSearch() {
    // 点击搜索按钮时，直接调用过滤逻辑，不需要重新加载所有数据
    this.filterSubcontractors();
  },

  // 跳转到新增页面
  goToAdd() {
    wx.navigateTo({ url: '/pages/manage/subcontractor/add' });
  },

  // 跳转到编辑页面
  goToEdit(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/manage/subcontractor/edit?id=${id}` });
  },

  // 重置密码
  resetPassword(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认重置',
      content: '确定要重置该分包商的密码吗？',
      confirmText: '确认',
      cancelText: '取消',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '重置中...' });
          wx.request({
            url: `http://localhost:8000/subcontractors/${id}/reset_password/`,
            method: 'POST',
            header: {
              'Authorization': 'Bearer ' + wx.getStorageSync('token')
            },
            success: (res) => {
              wx.showModal({
                title: '重置成功',
                content: `新密码：${res.data.new_password}\n请妥善保管！`,
                showCancel: false
              });
            },
            fail: () => {
              wx.showToast({ title: '重置失败', icon: 'none' });
            },
            complete: () => {
              wx.hideLoading();
            }
          });
        }
      }
    });
  },

  // 切换账号状态
  toggleStatus(e) {
    const id = e.currentTarget.dataset.id;
    const currentStatus = e.currentTarget.dataset.status;
    const newStatus = currentStatus === 1 ? 0 : 1;
    const actionText = newStatus === 1 ? '启用' : '禁用';

    wx.showModal({
      title: `确认${actionText}`,
      content: `确定要${actionText}该分包商账号吗？`,
      confirmText: '确认',
      cancelText: '取消',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: `${actionText}中...` });
          wx.request({
            url: `http://localhost:8000/subcontractors/${id}/`,
            method: 'PATCH',
            header: {
              'Authorization': 'Bearer ' + wx.getStorageSync('token'),
              'Content-Type': 'application/json'
            },
            data: { status: newStatus },
            success: () => {
              wx.showToast({ title: `${actionText}成功` });

              // 【重要修改】: 不再调用 loadSubcontractors()
              // 1. 更新原始数据 (subcontractors) 中该项的状态
              const updatedSubcontractors = this.data.subcontractors.map(item => {
                if (item.id === id) {
                  return { ...item, status: newStatus };
                }
                return item;
              });

              // 2. 使用 setData 更新原始数据，并在回调中重新过滤显示列表
              this.setData({
                subcontractors: updatedSubcontractors,
              }, () => {
                this.filterSubcontractors(); // 重新应用当前搜索过滤
              });
            },
            fail: () => {
              wx.showToast({ title: `${actionText}失败`, icon: 'none' });
            },
            complete: () => {
              wx.hideLoading();
            }
          });
        }
      }
    });
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id;
    const item = e.currentTarget.dataset.item;

    wx.navigateTo({
      url: `/pages/manage/subcontractor/detail?` +
           `id=${id}&` +
           `item=${encodeURIComponent(JSON.stringify(item))}`
    });
  }
});