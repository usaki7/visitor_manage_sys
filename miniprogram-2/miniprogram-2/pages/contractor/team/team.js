Page({
  data: {
    projectList: [],        // 项目列表
    filteredProjects: [],   // 过滤后的项目列表
    searchKey: '',          // 搜索关键词
    loading: true,          // 加载状态
    errorMsg: '',           // 错误信息
    sortType: 'latest'      // 排序类型：latest-最新创建，name-项目名称
  },

  onLoad() {
    // 加载项目列表
    this.loadProjects();
  },

  // 从后端获取项目列表
  loadProjects() {
    this.setData({ 
      loading: true,
      errorMsg: '' 
    });

    // 获取本地存储的token
    const token = wx.getStorageSync('token');
    if (!token) {
      this.setData({ 
        loading: false,
        errorMsg: '请先登录' 
      });
      return;
    }

    // 调用后端API获取项目列表
    wx.request({
      url: 'http://localhost:8000/projects/', // 后端项目接口
      method: 'GET',
      header: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      success: (res) => {
        console.log('项目列表API返回:', res);
        
        if (res.statusCode === 200) {
          // 成功获取项目列表
          let projects = [];
          
          // 检查数据结构
          if (res.data && res.data.data) {
            projects = res.data.data;
          } else if (res.data && Array.isArray(res.data)) {
            projects = res.data;
          } else if (res.data) {
            // 尝试从其他可能的位置获取项目数据
            projects = res.data.projects || res.data.projectList || [];
          }
          
          console.log('处理后的项目数据:', projects);
          
          if (Array.isArray(projects) && projects.length > 0) {
            // 确保项目数据包含必要的字段
            projects = projects.map(project => ({
              ...project,
              // 确保项目状态字段格式一致
              status: this.mapProjectStatus(project.status),
              // 确保日期格式正确
              createTime: project.create_time || project.createTime || '',
              startDate: project.start_date || project.startDate || '',
              // 其他可能需要的字段
              code: project.code || '',
              teamSize: project.teamSize || 0
            }));
            
            // 按创建时间排序（最新的在前）
            try {
              projects.sort((a, b) => new Date(b.createTime) - new Date(a.createTime));
            } catch (error) {
              console.error('排序错误:', error);
            }
          }
          
          this.setData({
            projectList: projects,
            filteredProjects: projects,
            loading: false // 关闭加载状态
          });
        } else if (res.statusCode === 401) {
          // Token无效或过期
          wx.removeStorageSync('token');
          this.setData({ 
            loading: false,
            errorMsg: '登录已过期，请重新登录' 
          });
        } else {
          this.setData({ 
            loading: false,
            errorMsg: '获取项目失败，请重试' 
          });
        }
      },
      fail: (err) => {
        console.error('获取项目列表失败:', err);
        this.setData({ 
          loading: false,
          errorMsg: '网络错误，无法连接服务器' 
        });
      },
      complete: () => {
        // 确保无论成功还是失败，都关闭加载状态
        this.setData({ loading: false });
      }
    });
  },

  // 映射项目状态
  mapProjectStatus(status) {
    // 根据后端返回的状态值映射为前端显示的状态
    if (typeof status === 'string') {
      if (status === 'doing' || status === 'in_progress') return '进行中';
      if (status === 'completed' || status === 'done') return '已完成';
      if (status === 'not_started') return '未开始';
      if (status === 'terminated') return '已终止';
      return status; // 如果是其他字符串状态，直接返回
    } else if (typeof status === 'number') {
      // 如果状态是数字，根据数字映射
      const statusMap = {
        0: '未开始',
        1: '进行中',
        2: '已终止',
        3: '已完成',
        4: '待审核'
      };
      return statusMap[status] || '未知状态';
    }
    return '未知状态';
  },

  // 搜索输入处理
  onSearchInput(e) {
    const searchKey = e.detail.value.trim();
    this.setData({ searchKey });
    
    // 根据搜索关键词过滤项目
    const filtered = this.data.projectList.filter(project => 
      (project.name && project.name.includes(searchKey)) || 
      (project.code && project.code.includes(searchKey))
    );
    
    this.setData({ filteredProjects: filtered });
  },

  // 切换排序方式
  toggleSort() {
    const newSortType = this.data.sortType === 'latest' ? 'name' : 'latest';
    this.setData({ sortType: newSortType });
    
    // 重新排序项目
    let sortedProjects = [...this.data.filteredProjects];
    
    if (newSortType === 'latest') {
      // 按创建时间排序（最新在前）
      sortedProjects.sort((a, b) => new Date(b.createTime || 0) - new Date(a.createTime || 0));
    } else {
      // 按项目名称排序（字母顺序）
      sortedProjects.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }
    
    this.setData({ filteredProjects: sortedProjects });
  },

  // 进入项目团队管理页面
  enterProjectTeam(e) {
    const project = e.currentTarget.dataset.project;
    // 跳转到项目团队页面，携带项目ID和名称
    wx.navigateTo({
      url: `/pages/contractor/team/project_team?projectId=${project.id}&projectName=${encodeURIComponent(project.name || '')}`
    });
  },

  // 显示筛选选项
  showFilter() {
    wx.showActionSheet({
      itemList: ['全部项目', '进行中项目', '已完成项目'],
      success: (res) => {
        const index = res.tapIndex;
        let filtered = [...this.data.projectList];
        
        // 根据选择的筛选条件过滤项目
        if (index === 1) {
          filtered = filtered.filter(project => project.status === '进行中');
        } else if (index === 2) {
          filtered = filtered.filter(project => project.status === '已完成');
        }
        
        this.setData({ filteredProjects: filtered });
      }
    });
  },

  // 返回上一页
  navBack() {
    wx.navigateBack({
      delta: 1
    });
  }
});