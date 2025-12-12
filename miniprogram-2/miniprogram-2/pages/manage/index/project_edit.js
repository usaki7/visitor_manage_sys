// 引入地图选点插件
const chooseLocation = requirePlugin('chooseLocation');

Page({
  data: {
    isEditMode: false,
    projectId: null,
    formData: {
      name: '',
      code: '',
      subcontractor: null,
      subcontractor_leader: null,
      start_date: '',
      end_date: '',
      checkin_location: '',
      status: null, // 用于存储项目状态的整数值
    },
    companyList: [],
    leaderList: [],
    selectedCompanyIndex: null,
    selectedLeaderIndex: null,
    minStartDate: '',
    // 项目状态选项及选中索引
    statusOptions: [
      { label: '未开始', value: 0 },
      { label: '进行中', value: 1 },
      { label: '已终止', value: 2 },
      { label: '已完成', value: 3 },
      { label: '待验收', value: 4 }
    ],
    selectedStatusIndex: null,
    // 移除了 canChangeStatus: false,

    showToast: false,
    toastMessage: '',
    toastAnimation: null,
    loading: false,
    canSubmit: false,
    showSuccess: false,
    successMessage: '',
  },

  onLoad(options) {
    const today = this.formatDate(new Date());
    this.setData({
      minStartDate: today,
      toastAnimation: wx.createAnimation({
        duration: 300,
        timingFunction: 'ease'
      })
    });

    // 移除了获取用户角色和设置 canChangeStatus 的逻辑

    this.loadCompanyList(() => {
      if (options.id) {
        this.setData({
          isEditMode: true,
          projectId: options.id
        });
        this.fetchProjectDetails(options.id);
      }
    });
  },

  onShow() {
    const location = chooseLocation.getLocation();
    if (location) {
      const fullAddress = `${location.name || '未知地点'}（${location.province}${location.city}${location.district}${location.address || ''}）`;
      this.setData({
        'formData.checkin_location': fullAddress
      }, this.validateForm);
    }
  },

  onUnload() {
    chooseLocation.setLocation(null);
  },

  formatDate(date) {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  },

  fetchProjectDetails(projectId) {
    this.setData({ loading: true });
    wx.request({
      url: `http://localhost:8000/projects/?ids=${projectId}`,
      method: 'GET',
      header: this.getAuthHeader(),
      success: (res) => {
        this.setData({ loading: false });
        if (res.statusCode === 200 && res.data.data && res.data.data.length > 0) {
          const project = res.data.data[0];

          let statusValue = null;
          switch (project.status) {
            case "not_started": statusValue = 0; break;
            case "doing": statusValue = 1; break;
            case "terminated": statusValue = 2; break;
            case "completed": statusValue = 3; break;
            case "pending": statusValue = 4; break;
            default: statusValue = 1; // 默认进行中
          }
          const selectedStatusIndex = this.data.statusOptions.findIndex(opt => opt.value === statusValue);

          this.setData({
            formData: {
              name: project.name || '',
              code: project.code || '',
              subcontractor: project.subcontractor ? project.subcontractor.id : null,
              subcontractor_leader: project.subcontractor_leader ? project.subcontractor_leader.id : null,
              start_date: project.start_date || '',
              end_date: project.end_date || '',
              checkin_location: project.location || '',
              status: statusValue, // 设置表单中的状态值
            },
            selectedStatusIndex: selectedStatusIndex !== -1 ? selectedStatusIndex : 1, // 确保有默认选中项
          }, () => {
            if (project.subcontractor && this.data.companyList.length > 0) {
              const companyIndex = this.data.companyList.findIndex(c => c.id === project.subcontractor.id);
              if (companyIndex !== -1) {
                this.setData({ selectedCompanyIndex: companyIndex });
                this.loadLeaderList(project.subcontractor.id, () => {
                  if (project.subcontractor_leader && this.data.leaderList.length > 0) {
                    const leaderIndex = this.data.leaderList.findIndex(l => l.id === project.subcontractor_leader.id);
                    if (leaderIndex !== -1) {
                      this.setData({ selectedLeaderIndex: leaderIndex });
                    }
                  }
                  this.validateForm();
                });
              }
            } else {
              this.validateForm();
            }
          });
        } else {
          this.showToast(res.data.msg || '获取项目详情失败或项目不存在');
          wx.navigateBack();
        }
      },
      fail: (err) => {
        this.setData({ loading: false });
        console.error('获取项目详情请求失败', err);
        this.showToast('网络错误，无法获取项目详情');
        wx.navigateBack();
      }
    });
  },

  loadCompanyList(callback) {
    this.setData({ loading: true });
    wx.request({
      url: 'http://localhost:8000/companies/',
      method: 'GET',
      header: this.getAuthHeader(),
      success: (res) => {
        this.setData({ loading: false });
        if (res.data.code === 200 && res.data.data.length) {
          this.setData({ companyList: res.data.data });
        } else {
          this.showToast(res.data.message || '未获取到公司数据');
        }
      },
      fail: (err) => {
        this.setData({ loading: false });
        console.error('加载公司列表失败', err);
        this.showToast('加载公司列表失败，请重试');
      },
      complete: () => {
        callback && callback();
      }
    });
  },

  loadLeaderList(companyId, callback) {
    if (!companyId) {
      this.setData({ leaderList: [], selectedLeaderIndex: null, 'formData.subcontractor_leader': null });
      callback && callback();
      return;
    }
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
          this.setData({ leaderList: leaders });
        } else {
          this.showToast(res.data.message || '未获取到负责人数据');
        }
      },
      fail: (err) => {
        this.setData({ loading: false });
        console.error('加载负责人列表失败', err);
        this.showToast('加载负责人列表失败，请重试');
      },
      complete: () => {
        callback && callback();
      }
    });
  },

  onInputChange(e) {
    const { field } = e.currentTarget.dataset;
    const value = e.detail.value.trim();
    this.setData({ [`formData.${field}`]: value }, this.validateForm);
  },

  onCompanyChange(e) {
    const index = e.detail.value;
    const company = this.data.companyList[index];
    this.setData({
      selectedCompanyIndex: index,
      formData: { ...this.data.formData, subcontractor: company.id }
    }, () => {
      this.setData({
        selectedLeaderIndex: null,
        'formData.subcontractor_leader': null
      });
      this.loadLeaderList(company.id);
      this.validateForm();
    });
  },

  onLeaderChange(e) {
    const index = e.detail.value;
    const leader = this.data.leaderList[index];
    this.setData({
      selectedLeaderIndex: index,
      formData: { ...this.data.formData, subcontractor_leader: leader.id }
    }, this.validateForm);
  },

  onDateChange(e) {
    const { field } = e.currentTarget.dataset;
    this.setData({ [`formData.${field}`]: e.detail.value }, this.validateForm);
  },

  onStatusChange(e) {
    const index = e.detail.value;
    const selectedStatus = this.data.statusOptions[index];
    this.setData({
      selectedStatusIndex: index,
      'formData.status': selectedStatus.value // 将整数值存入 formData
    }, this.validateForm);
  },

  generateProjectCode() {
    const year = new Date().getFullYear();
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    const code = `XM${year}${randomNum}`;
    this.setData({ 'formData.code': code }, this.validateForm);
    this.showToast('项目编号已生成');
  },

  selectLocation() {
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

  getLocation() {
    this.setData({ loading: true });
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        const location = `当前位置：(${res.latitude.toFixed(6)}, ${res.longitude.toFixed(6)})`;
        console.log('当前位置数据更新：', location);
        this.setData({
          'formData.checkin_location': location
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

  chooseLocation() {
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
          key: 'CBHBZ-R7RCB-M37UU-JW2AW-H7LE2-EVBBB',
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

  validateForm() {
    const { name, code, subcontractor, start_date } = this.data.formData;
    const isValid = !!name && !!code && subcontractor !== null && !!start_date;
    this.setData({ canSubmit: isValid });
    return isValid;
  },

  onSubmit(e) {
    if (!this.validateForm()) return;

    this.setData({ loading: true });

    const params = {
      name: this.data.formData.name,
      code: this.data.formData.code,
      subcontractor: this.data.formData.subcontractor,
      subcontractor_leader: this.data.formData.subcontractor_leader,
      start_date: this.data.formData.start_date,
      end_date: this.data.formData.end_date || '',
      checkin_location: this.data.formData.checkin_location || '',
      // 仅在编辑模式下发送 status
      ...(this.data.isEditMode && { status: this.data.formData.status })
    };

    const url = this.data.isEditMode ? `http://localhost:8000/projects/${this.data.projectId}/` : 'http://localhost:8000/api/projects/';
    const method = this.data.isEditMode ? 'PUT' : 'POST';

    wx.request({
      url: url,
      method: method,
      header: {
        ...this.getAuthHeader(),
        'Content-Type': 'application/json'
      },
      data: params,
      success: (res) => {
        this.setData({ loading: false });

        if (res.statusCode === 200 || res.statusCode === 201) {
          this.setData({
            showSuccess: true,
            successMessage: this.data.isEditMode ? '项目信息修改成功！' : '项目创建成功！'
          });
        } else if (res.statusCode === 403) {
          // 权限不足的提示，由后端返回
          this.showToast(res.data.msg || '权限不足，无法执行此操作');
        } else if (res.statusCode === 400) {
          this.showToast(res.data.msg || '参数错误，请检查输入');
        } else {
          this.showToast(res.data.msg || (this.data.isEditMode ? '修改失败' : '创建失败'));
        }
      },
      fail: (err) => {
        this.setData({ loading: false });
        console.error('请求失败', err);
        this.showToast('网络错误，操作失败');
      }
    });
  },

  onCancel() {
    wx.showModal({
      title: '提示',
      content: this.data.isEditMode ? '确定要放弃修改吗？' : '确定要放弃创建项目吗？',
      cancelText: '继续编辑',
      confirmText: '放弃',
      success: (res) => {
        if (res.confirm) wx.navigateBack();
      }
    });
  },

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

  getAuthHeader() {
    const token = wx.getStorageSync('token');
    return token ? { 'Authorization': `Bearer ${token}` } : {};
  },

  onCloseSuccessModal() {
    this.setData({ showSuccess: false });
    wx.navigateBack();
    const pages = getCurrentPages();
    if (pages.length > 1) {
      const prevPage = pages[pages.length - 2];
      if (prevPage.onPullDownRefresh) {
        prevPage.onPullDownRefresh();
      } else if (prevPage.getProjectList) {
        prevPage.getProjectList();
      }
    }
  },
});