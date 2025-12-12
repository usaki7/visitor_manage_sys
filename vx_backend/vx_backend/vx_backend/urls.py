"""
URL configuration for vx_backend project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path
from rest_framework.routers import DefaultRouter

from app01 import views
from django.urls import path, include
from rest_framework_simplejwt.views import TokenRefreshView

from app01.views import SubcontractorRecordsView, SubcontractorManagementView, CreateProjectView, ProjectView, \
    BatchCreateUsersView, ProjectTeamView, ProjectTeamMemberManageView, CheckinView, SafetyGuidelineViewSet

router = DefaultRouter()
router.register(
    r'safety-guidelines',
    SafetyGuidelineViewSet,
    basename='safety-guideline'
)


urlpatterns = [
    path('admin/', admin.site.urls),
    path('user/',views.userinfo),
    path('login/',views.login),
    path('register/',views.register),
    path('subcontractors/',views.subcontractor),
    path('companies/',views.company),
    path('user/info/',views.userinfo),
    path('user/update_all/',views.update_all),
    # 获取分包商操作记录的接口
    # 获取分包商操作记录的接口
    path(
        'subcontractors/<int:user_id>/records/',
        SubcontractorRecordsView.as_view(),
        name='subcontractor-records'
    ),
    # 之前的禁用账号接口（示例）
    path(
        'subcontractors/<int:user_id>/manage/',
        SubcontractorManagementView.as_view(),
        name='subcontractor-management'
    ),
    path('api/projects/', CreateProjectView.as_view(), name='create-project'),
    path('projects/', ProjectView.as_view(), name='project-list'),
    path('projects/<int:project_id>/', ProjectView.as_view(), name='project-detail'),
    path('api/users/batch-import/', BatchCreateUsersView.as_view(), name='batch_create_users'),

    path('projects/<int:project_id>/team/', ProjectTeamView.as_view(), name='project_team'),
    # 添加团队成员
    path('projects/<int:project_id>/team/members/', ProjectTeamMemberManageView.as_view(), name='add_team_member'),
    # 移除团队成员
    path('projects/<int:project_id>/team/members/<int:member_id>/', ProjectTeamMemberManageView.as_view(),
         name='remove_team_member'),
    path('api/common/map/', views.map_api, name='common_map_api'),
    path('api/common/get-map-key/', views.get_map_key, name='get_map_key'),
    path('api/checkin/', CheckinView.as_view(), name='checkin'),
    path('api/', include(router.urls)),

]
