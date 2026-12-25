import { useCallback, useEffect, useState } from 'react';

export type Locale = 'zh' | 'en';

const LOCALE_STORAGE_KEY = 'mesh_lan_locale';

const zh = {
  // Common
  'common.cancel': '取消',
  'common.confirm': '确认',
  'common.close': '关闭',
  'common.processing': '处理中...',
  'common.refresh': '刷新',
  'common.memory': '内存',
  'common.offline': '离线',
  'common.allNodes': '全部节点',
  'common.allNamespaces': '全部 Namespace',
  'common.allStatuses': '全部状态',
  'common.none': '无',

  // Theme & Language
  'theme.aurora': 'Aurora 主题',
  'theme.obsidian': 'Obsidian 主题',
  'theme.auroraShort': 'Aurora',
  'theme.obsidianShort': 'Obsidian',
  'lang.switch': 'EN',

  // Login
  'login.subtitle': '内网 Mesh 组网 · 集群工作负载统一管控',
  'login.accessKey': '访问密钥 (Access Key)',
  'login.placeholder': '请输入控制面访问密钥',
  'login.submit': '进入控制台',
  'login.submitting': '正在验证并连接集群...',
  'login.failed': '登录失败',

  // TopBar
  'tab.overview': '总览',
  'tab.topology': '拓扑',
  'tab.nodes': '节点',
  'tab.pods': '服务',
  'tab.gateway': '网关与安全',
  'tab.events': '事件',
  'topbar.updatedAt': '更新于',
  'topbar.refresh5s': '5s 刷新',
  'topbar.refresh15s': '15s 刷新',
  'topbar.refreshManual': '手动刷新',
  'topbar.logout': '退出',

  // Stats
  'stats.onlineNodes': '在线节点 (Nodes)',
  'stats.allHealthy': '全节点健康在线',
  'stats.nodesOffline': '{count} 个节点离线',
  'stats.runningPods': '运行中 Pods',
  'stats.managedUnits': '跨节点受管 systemd / 服务单元',
  'stats.clusterMemory': '集群内存占用',
  'stats.abnormalServices': '异常服务',
  'stats.needsAttention': '需关注',
  'stats.hasCrash': '存在 CrashLoopBackOff 或未知状态',
  'stats.noCrash': '当前无异常崩溃服务',

  // MetricsChart
  'metrics.title': '节点资源趋势 (15s 采样)',
  'metrics.memory': '内存',
  'metrics.load': 'Load 1m',
  'metrics.collecting': '正在采集节点时序指标（每 15 秒采样一次，请稍候）...',
  'metrics.samples': '共 {count} 个采样点',

  // TopologyView
  'topo.empty': '暂无节点数据，无法生成 Mesh 拓扑视图',
  'topo.title': 'Mesh 组网实时拓扑',
  'topo.meshTunnel': 'Mesh 隧道',
  'topo.noTelemetry': '暂无 Peer 延迟遥测',
  'topo.offlineErr': '节点离线: {err}',
  'topo.agentUnreachable': '无法连接 Agent',
  'topo.inspectPods': '查看 {node} 上的 Pods',
  'topo.selectNode': '请选择一个节点',
  'topo.matrixTitle': 'Peer RTT 延迟矩阵',
  'topo.sourceNode': '源节点',
  'topo.openBtn': '打开 Mesh 交互拓扑视图',

  // NodeGrid
  'nodes.title': '节点状态 (Nodes)',
  'nodes.empty': '暂无节点信息',
  'nodes.viewPods': '查看节点 Pods',

  // PodTable
  'pods.title': '工作负载与服务 (Pods)',
  'pods.searchPlaceholder': '搜索名称 / unit / label...',
  'pods.registerBtn': '接入服务',
  'pods.colName': 'Pod / Labels',
  'pods.colNamespace': 'Namespace',
  'pods.colNode': '所在节点',
  'pods.colStatus': '状态 / 探针',
  'pods.colRestarts': '重启',
  'pods.colMemory': '内存',
  'pods.colPid': 'PID',
  'pods.colActions': '管控操作',
  'pods.empty': '暂无匹配的 Pod 服务',
  'pods.start': '启动',
  'pods.restart': '重启',
  'pods.stop': '停止',
  'pods.logs': 'Logs',
  'pods.removeTitle': '移除服务托管',
  'pods.removeDesc': '确定从 {node} 的控制面托管列表中移除 {name} 吗？（不会停止底层 systemd 服务本身）',
  'pods.removeConfirm': '确认移除',
  'pods.stopTitle': '确认停止服务',
  'pods.stopDesc': '确定要停止节点 {node} 上的 {name} ({unit}) 吗？',
  'pods.stopConfirm': '确认停止',

  // EventsView
  'events.title': '集群事件流 (Events)',
  'events.searchPlaceholder': '搜索对象 / 原因 / 消息...',
  'events.allTypes': '全部级别',
  'events.colTime': '时间',
  'events.colType': '级别',
  'events.colReason': '原因',
  'events.colObject': '对象',
  'events.colNode': '节点',
  'events.colMessage': '详情',
  'events.empty': '暂无集群事件记录',

  // RegisterWorkloadModal
  'reg.title': '接入项目服务 (Register Workload)',
  'reg.targetNode': '目标节点',
  'reg.podName': 'Pod 名称',
  'reg.podPlaceholder': '例如: my-api',
  'reg.unitPlaceholder': '例如: my-api.service',
  'reg.kind': '类型 (Kind)',
  'reg.restartPolicy': '重启策略',
  'reg.policyAlways': 'Always (探针失败自动重启)',
  'reg.policyNever': 'Never (仅告警不重启)',
  'reg.labels': 'Labels (逗号分隔 key=value)',
  'reg.probe': '健康探针',
  'reg.probeNone': '不启用',
  'reg.probeTarget': '探针目标地址',
  'reg.probeDisabled': '未启用探针',
  'reg.submitting': '接入中...',
  'reg.submit': '确认接入',

  // LogDrawer
  'logs.searchPlaceholder': '过滤日志关键字...',
  'logs.lines': '{count} 行',
  'logs.follow': '5s 追踪',
  'logs.wrap': '换行',
  'logs.copied': '已复制',
  'logs.copy': '复制',
  'logs.export': '导出',
  'logs.loading': '正在加载日志...',
  'logs.noMatch': '没有匹配该关键字的日志行',
  'logs.empty': '(暂无日志输出)',
  'logs.loadFailed': '加载日志失败: {err}',

  // Gateway & Security
  'gateway.ingresses': 'Ingress 域名路由',
  'gateway.certs': 'TLS 证书监控',
  'gateway.hardenedNodes': '已加固节点',
  'gateway.expiringSoon': '{count} 张临期 (<7 天)',
  'gateway.allCertsOk': '证书有效期正常',
  'gateway.ddosBaseline': '内核 SYN Cookies / Backlog / RP Filter',
  'gateway.ingressTitle': 'Ingress 域名与反代路由',
  'gateway.colNode': '节点',
  'gateway.colDomains': '域名 / IP',
  'gateway.colPorts': '端口',
  'gateway.colTarget': '转发目标 / 重定向',
  'gateway.colConfig': '配置文件',
  'gateway.noIngress': '暂无 Nginx Ingress 路由',
  'gateway.certsTitle': 'TLS 证书状态与自动续期',
  'gateway.colSan': 'SAN / 绑定域名',
  'gateway.colIssuer': '签发机构',
  'gateway.colExpiry': '到期时间',
  'gateway.colDaysLeft': '剩余天数',
  'gateway.colAutoRenew': '自动续期',
  'gateway.colAction': '操作',
  'gateway.renewBtn': '立即续期',
  'gateway.renewEnabled': '已开启',
  'gateway.renewDisabled': '未配置',
  'gateway.noCerts': '未检测到本地 TLS 证书',
  'gateway.secTitle': '节点安全与防 DDoS 基线',
  'gateway.colFirewall': '防火墙',
  'gateway.colRateLimit': 'Nginx 限流',
  'gateway.colPosture': '状态',
  'gateway.hardenBtn': '一键加固',
  'gateway.hardened': '已加固',
  'gateway.unhardened': '待加固',
  'gateway.active': '已开启',
  'gateway.inactive': '未开启',
  'gateway.noSecurity': '暂无节点安全数据',
  'toast.certRenewed': '{node}: TLS 证书续期已触发',
  'toast.secHardened': '{node}: 防 DDoS 内核加固已生效',

  // Toasts & Errors
  'toast.actionSuccess': '{node} / {name}: {action} 成功',
  'toast.actionFailed': '操作失败: {err}',
  'toast.registered': '{node} / {name}: 已接入托管',
  'toast.registerFailed': '接入失败: {err}',
  'toast.removed': '已从 {node} 移除托管服务 {name}',
  'toast.removeFailed': '移除失败: {err}',
  'err.overviewFailed': '获取集群状态失败: {err}',
} as const;

export type TranslationKey = keyof typeof zh;

const en: Record<TranslationKey, string> = {
  // Common
  'common.cancel': 'Cancel',
  'common.confirm': 'Confirm',
  'common.close': 'Close',
  'common.processing': 'Processing...',
  'common.refresh': 'Refresh',
  'common.memory': 'Memory',
  'common.offline': 'Offline',
  'common.allNodes': 'All Nodes',
  'common.allNamespaces': 'All Namespaces',
  'common.allStatuses': 'All Statuses',
  'common.none': 'None',

  // Theme & Language
  'theme.aurora': 'Aurora Theme',
  'theme.obsidian': 'Obsidian Theme',
  'theme.auroraShort': 'Aurora',
  'theme.obsidianShort': 'Obsidian',
  'lang.switch': '中文',

  // Login
  'login.subtitle': 'Private Mesh Networking · Unified Workload Control',
  'login.accessKey': 'Access Key',
  'login.placeholder': 'Enter control-plane access key',
  'login.submit': 'Sign In',
  'login.submitting': 'Verifying & connecting...',
  'login.failed': 'Login failed',

  // TopBar
  'tab.overview': 'Overview',
  'tab.topology': 'Topology',
  'tab.nodes': 'Nodes',
  'tab.pods': 'Pods',
  'tab.gateway': 'Gateway',
  'tab.events': 'Events',
  'topbar.updatedAt': 'Updated',
  'topbar.refresh5s': '5s Auto',
  'topbar.refresh15s': '15s Auto',
  'topbar.refreshManual': 'Manual',
  'topbar.logout': 'Sign out',

  // Stats
  'stats.onlineNodes': 'Online Nodes',
  'stats.allHealthy': 'All nodes healthy',
  'stats.nodesOffline': '{count} node(s) offline',
  'stats.runningPods': 'Running Pods',
  'stats.managedUnits': 'Managed systemd / service units',
  'stats.clusterMemory': 'Cluster Memory',
  'stats.abnormalServices': 'Unhealthy Pods',
  'stats.needsAttention': 'Attention',
  'stats.hasCrash': 'CrashLoopBackOff or Unknown state detected',
  'stats.noCrash': 'No crashing services detected',

  // MetricsChart
  'metrics.title': 'Node Resource Trends (15s)',
  'metrics.memory': 'Memory',
  'metrics.load': 'Load 1m',
  'metrics.collecting': 'Collecting time-series metrics (sampled every 15s)...',
  'metrics.samples': '{count} samples',

  // TopologyView
  'topo.empty': 'No node data available for Mesh topology',
  'topo.title': 'Mesh Network Topology',
  'topo.meshTunnel': 'Mesh Tunnel',
  'topo.noTelemetry': 'No peer RTT telemetry',
  'topo.offlineErr': 'Node offline: {err}',
  'topo.agentUnreachable': 'Agent unreachable',
  'topo.inspectPods': 'Inspect Pods on {node}',
  'topo.selectNode': 'Select a node',
  'topo.matrixTitle': 'Peer RTT Latency Matrix',
  'topo.sourceNode': 'Source',
  'topo.openBtn': 'Open Mesh Topology',

  // NodeGrid
  'nodes.title': 'Nodes',
  'nodes.empty': 'No nodes configured',
  'nodes.viewPods': 'Inspect Pods',

  // PodTable
  'pods.title': 'Workloads & Services (Pods)',
  'pods.searchPlaceholder': 'Search name / unit / label...',
  'pods.registerBtn': 'Register',
  'pods.colName': 'Pod / Labels',
  'pods.colNamespace': 'Namespace',
  'pods.colNode': 'Node',
  'pods.colStatus': 'Status / Probe',
  'pods.colRestarts': 'Restarts',
  'pods.colMemory': 'Memory',
  'pods.colPid': 'PID',
  'pods.colActions': 'Actions',
  'pods.empty': 'No matching Pods found',
  'pods.start': 'Start',
  'pods.restart': 'Restart',
  'pods.stop': 'Stop',
  'pods.logs': 'Logs',
  'pods.removeTitle': 'Unregister Workload',
  'pods.removeDesc': 'Remove {name} from {node} control-plane management? (Does not stop the underlying systemd unit)',
  'pods.removeConfirm': 'Remove',
  'pods.stopTitle': 'Stop Service',
  'pods.stopDesc': 'Stop {name} ({unit}) on node {node}?',
  'pods.stopConfirm': 'Stop',

  // EventsView
  'events.title': 'Cluster Events',
  'events.searchPlaceholder': 'Search object / reason / message...',
  'events.allTypes': 'All Levels',
  'events.colTime': 'Time',
  'events.colType': 'Level',
  'events.colReason': 'Reason',
  'events.colObject': 'Object',
  'events.colNode': 'Node',
  'events.colMessage': 'Message',
  'events.empty': 'No cluster events recorded',

  // RegisterWorkloadModal
  'reg.title': 'Register Workload',
  'reg.targetNode': 'Target Node',
  'reg.podName': 'Pod Name',
  'reg.podPlaceholder': 'e.g. my-api',
  'reg.unitPlaceholder': 'e.g. my-api.service',
  'reg.kind': 'Kind',
  'reg.restartPolicy': 'Restart Policy',
  'reg.policyAlways': 'Always (Auto-restart on probe failure)',
  'reg.policyNever': 'Never (Alert only)',
  'reg.labels': 'Labels (comma-separated key=value)',
  'reg.probe': 'Health Probe',
  'reg.probeNone': 'Disabled',
  'reg.probeTarget': 'Probe Target',
  'reg.probeDisabled': 'Probe disabled',
  'reg.submitting': 'Registering...',
  'reg.submit': 'Register',

  // LogDrawer
  'logs.searchPlaceholder': 'Filter log lines...',
  'logs.lines': '{count} lines',
  'logs.follow': '5s Follow',
  'logs.wrap': 'Wrap',
  'logs.copied': 'Copied',
  'logs.copy': 'Copy',
  'logs.export': 'Export',
  'logs.loading': 'Loading logs...',
  'logs.noMatch': 'No log lines match your filter',
  'logs.empty': '(No log output)',
  'logs.loadFailed': 'Failed to load logs: {err}',

  // Gateway & Security
  'gateway.ingresses': 'Ingress Routes',
  'gateway.certs': 'TLS Certificates',
  'gateway.hardenedNodes': 'Hardened Nodes',
  'gateway.expiringSoon': '{count} expiring (<7d)',
  'gateway.allCertsOk': 'All certificates healthy',
  'gateway.ddosBaseline': 'Kernel SYN Cookies / Backlog / RP Filter',
  'gateway.ingressTitle': 'Ingress Domains & Proxy Routes',
  'gateway.colNode': 'Node',
  'gateway.colDomains': 'Domains / IP',
  'gateway.colPorts': 'Ports',
  'gateway.colTarget': 'Target / Redirect',
  'gateway.colConfig': 'Config File',
  'gateway.noIngress': 'No Nginx ingress routes detected',
  'gateway.certsTitle': 'TLS Certificates & Auto-Renewal',
  'gateway.colSan': 'SAN / Subject',
  'gateway.colIssuer': 'Issuer',
  'gateway.colExpiry': 'Expires At',
  'gateway.colDaysLeft': 'Days Left',
  'gateway.colAutoRenew': 'Auto-Renew',
  'gateway.colAction': 'Action',
  'gateway.renewBtn': 'Renew Now',
  'gateway.renewEnabled': 'Enabled',
  'gateway.renewDisabled': 'Disabled',
  'gateway.noCerts': 'No local TLS certificates found',
  'gateway.secTitle': 'Node Security & Anti-DDoS Posture',
  'gateway.colFirewall': 'Firewall',
  'gateway.colRateLimit': 'Nginx Rate Limit',
  'gateway.colPosture': 'Posture',
  'gateway.hardenBtn': 'Harden Now',
  'gateway.hardened': 'Hardened',
  'gateway.unhardened': 'Needs Harden',
  'gateway.active': 'Active',
  'gateway.inactive': 'Inactive',
  'gateway.noSecurity': 'No node security data',
  'toast.certRenewed': '{node}: TLS certificate renewal triggered',
  'toast.secHardened': '{node}: Kernel anti-DDoS hardening applied',

  // Toasts & Errors
  'toast.actionSuccess': '{node} / {name}: {action} succeeded',
  'toast.actionFailed': 'Action failed: {err}',
  'toast.registered': '{node} / {name}: workload registered',
  'toast.registerFailed': 'Registration failed: {err}',
  'toast.removed': 'Removed {name} from {node}',
  'toast.removeFailed': 'Removal failed: {err}',
  'err.overviewFailed': 'Failed to fetch cluster overview: {err}',
};

export type TFunction = (key: TranslationKey, vars?: Record<string, string | number>) => string;

function readInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'zh';
}

export function useI18n() {
  const [locale, setLocale] = useState<Locale>(readInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage access errors
    }
  }, [locale]);

  const toggleLocale = useCallback(() => {
    setLocale((prev) => (prev === 'zh' ? 'en' : 'zh'));
  }, []);

  const t: TFunction = useCallback(
    (key, vars) => {
      const dict = locale === 'zh' ? zh : en;
      let text: string = dict[key] ?? zh[key] ?? key;
      if (vars) {
        Object.entries(vars).forEach(([k, v]) => {
          text = text.replace(`{${k}}`, String(v));
        });
      }
      return text;
    },
    [locale]
  );

  return { locale, setLocale, toggleLocale, t };
}
