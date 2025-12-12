// common/utils/route.js
/**
 * 根据角色跳转不同首页
 * role = 1  → 项目经理   => switchTab  到 manage 分包首页
 * role = 3  → 承包商     => redirectTo 到 contractor 分包首页
 * role = 4  → 普通用户   => redirectTo 到 user 分包首页（模仿承包商逻辑）
 */
export function routeByRole(role) {
  const pages = getCurrentPages();
  const curRoute = pages.length ? pages[pages.length - 1].route : '';

  // 1. 项目经理：原有逻辑，不变
  if (role === 1) {
    const target = '/pages/manage/index/index';
    if (curRoute !== target) wx.switchTab({ url: target });
    return;
  }

  // 2. 承包商：原有逻辑，作为普通用户分支的模仿基准
  if (role === 3) {
    const target = '/pages/contractor/index/index';     // 注意 independent 分包写完整物理路径
    if (curRoute !== target) wx.redirectTo({ url: target });
    return;
  }

  // 3. 普通用户：完全模仿承包商逻辑
  if (role === 4) {
    const target = '/pages/user/index/index';          // 同承包商：independent分包写完整物理路径
    if (curRoute !== target) wx.redirectTo({ url: target }); // 同承包商：用redirectTo跳转，避免重复跳转
    return;
  }

  // 兜底：未知角色返回登录页（原有逻辑，不变）
  wx.redirectTo({ url: '/pages/login/login' });
}