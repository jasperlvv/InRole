# InRole 上线运营与移动端上架新手手册

版本日期：2026年11月27日。适用域名：inrole.net。适用项目：当前 InRole 网页工程。

这份手册带你完成三件事：把网站部署到阿里云、上线后管理内容和更新功能、准备并提交 iOS 与 Android 应用。先完成网站部分，再读移动端部分，不需要第一天做完全部。

**目前的事实：**你已购买域名；本机网页和数据库已启动预览。当前工程有网站部署文件和管理后台，没有可直接提交商店的 iOS 或 Android 工程。本手册是操作方案，不代表服务器已经购买、网站已经部署、备案或商店审核已经完成。

每一步都标了操作位置和成功标志。操作失败时停在该步，保存错误文字，不要跳过继续。控制台菜单可能调整，以实际页面和文末官方链接为准。

## 先看路线

| 阶段 | 你要做什么 | 做完得到什么 |
| --- | --- | --- |
| 第一阶段 | 购买服务器、解析域名、部署网页、测试与备份 | https://inrole.net 可以使用 |
| 第二阶段 | 添加人物、审核内容、发布版本、监测和备份 | 可以持续运营的网站 |
| 第三阶段 | 开发并测试移动客户端，准备账号与资质 | 可安装的手机测试版本 |
| 第四阶段 | 分别提交苹果、Google Play 和选定的大陆安卓商店 | 审核通过后在对应商店下载 |

网站上线、苹果上架、Google Play 上架、大陆安卓商店上架，是四项独立工作。一个完成，不代表其他自动完成。

## 阅读和复制命令的方法

- **阿里云控制台**：你在浏览器里点击操作。
- **本机 PowerShell**：你自己的 Windows 电脑终端，通常显示 `PS C:\...>`。
- **服务器终端**：远程进入 Ubuntu 后的终端，通常显示 `root@...#`。Linux 命令在这里执行。
- **开发者操作**：需要修改或构建软件，可以交给我或其他维护者完成；你负责预览和确认效果。
- 只复制代码块内容，不复制标题和说明。出现“你的IP”“你的账号ID”“实际文件名”时，先替换再运行。
- 服务器目录统一使用 `/opt/InRole`，注意 Linux 区分大小写，不混用旧指南里的 `/opt/inrole`。
- 同一个代码块按顺序执行，出现错误就停下。`nano` 是文本编辑器：Ctrl＋O、回车保存，Ctrl＋X退出。
- 密码、私钥、恢复码、`.env` 和备份密钥不发给别人，不上传 GitHub，不截图公开。

### 新手词汇对照

| 名称 | 你可以这样理解 |
| --- | --- |
| 域名 | 网站地址，比如 inrole.net |
| 服务器 | 一台持续开机、运行网站的远程电脑 |
| 公网IP | 服务器在互联网中的地址 |
| DNS解析 | 把域名指向服务器IP |
| Docker | 把网站、数据库等分别装在容器中运行 |
| 镜像 | 构建好的软件版本 |
| 数据卷 | 数据库和上传文件的长期存储位置 |
| HTTPS | 浏览器与网站之间的加密连接 |
| 数据库迁移 | 按版本更新数据库结构，保留原有数据 |
| Git提交号 | 用来准确标识某一次代码版本 |
| APK与AAB | Android安装包与发布包；AAB不能直接点开安装 |
| Bundle ID与包名 | 手机应用的固定身份标识，不是显示名称 |

## 第一部分 开始前准备

### 第1步 建立自己的部署记录

**位置：本机私人笔记或密码管理器。执行人：你。**

保存下面这些信息，密码和私钥另外存到密码管理器或加密存储，不填进普通共享表格。

| 项目 | 你填写的内容 |
| --- | --- |
| 域名 | inrole.net |
| 阿里云账号 | 自己拥有并能找回的账号 |
| 服务器产品和地域 | 例如轻量服务器 中国香港 |
| 服务器公网IPv4 | 购买后填写 |
| 系统和架构 | Ubuntu 24.04 x86_64 |
| SSH登录用户名 | 以控制台实际显示为准 |
| 服务器代码目录 | /opt/InRole |
| GitHub仓库 | https://github.com/jasperlvv/InRole |
| 当前上线提交号和镜像名 | 发布时填写 |
| 网站管理员ID | 注册后填写 |
| 网站联系邮箱 | 你实际能收信的邮箱 |
| 域名和服务器到期日 | 设置自己的续费提醒 |

**成功标志：**你知道服务器、域名和代码分别在哪里，也能找回这些账号。

### 第2步 确定服务地区和公开条件

**位置：阿里云控制台与官方咨询渠道。执行人：你，必要时由有经验的维护者协助。**

这份部署教程默认中国香港节点，便于先搭建单节点网站。香港到大陆的速度需要用真实网络测试，不能保证所有运营商和地区都稳定。

如果使用中国内地服务器，应先完成 ICP 备案再对外提供网站服务。香港节点通常无需 ICP 备案，但不是其他要求的豁免；公安联网备案及面向大陆提供服务的具体义务，按实际主体、服务范围和官方要求落实。[阿里云说明](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/icp-filing-application-overview)

**InRole 的具体待确认项：**当前注册只有ID和密码。面向中国大陆开放发帖、评论时，需要核对真实身份认证、内容审核和相关评估要求，不能把这个注册方式直接视为已经满足公开社区要求。公开显示的人物和 @账号，与后台身份认证是不同层面的设计；本手册不会替你改变注册规则。[网信办跟帖评论规定](https://www.cac.gov.cn/2022-11/16/c_1670253725725039.htm)

**成功标志：**确定首发地区和主体。未解决的公开条件继续保留为未完成；可以先按本手册给网站加临时访问口令，自行验收，不开始公开推广。

## 第二部分 购买服务器并连接

### 第3步 购买一台服务器

**位置：阿里云控制台。执行人：你。**

搜索“轻量应用服务器”，选择系统镜像。若香港轻量套餐不可用，可改选香港 ECS，仍使用下面同一套 Docker 部署方式。

| 配置 | 初期建议 |
| --- | --- |
| 地域 | 中国香港 |
| 操作系统 | Ubuntu 24.04 LTS |
| CPU架构 | x86_64 AMD64 |
| CPU和内存 | 2核4GB，作为初期建议，不是并发承诺 |
| 系统盘 | 建议至少60GB，视频和图片较多时增加 |
| 公网 | 必须有可用公网IPv4 |
| 购买周期 | 先短期验证，记录续费价格 |
| 网络费用 | 看清带宽、流量上限、超额规则 |

先不增加负载均衡、独立云数据库、CDN等额外组件。当前数据库和网站放在同一台服务器，后续按负载扩容。

**成功标志：**实例状态为运行中，记录公网IP。已有服务器不要随意重装系统；重装可能清除数据。

### 第4步 配置云防火墙

**位置：轻量服务器的防火墙，或 ECS 的安全组入方向。执行人：你。**

| 协议端口 | 来源 | 用途 |
| --- | --- | --- |
| TCP 80 | 0.0.0.0/0 | HTTP与证书验证 |
| TCP 443 | 0.0.0.0/0 | HTTPS网站 |
| TCP 22 | 优先只允许你当前公网IP/32 | SSH维护 |
| UDP 443 | 可选 0.0.0.0/0 | HTTP/3 |

不要对外放行3000和5432。3000是内部应用端口，5432是数据库端口。若系统内部已开启防火墙，还要核对内部规则，不要为排错直接关闭所有防护。[阿里云防火墙文档](https://help.aliyun.com/zh/simple-application-server/user-guide/manage-the-firewall-of-a-server)

**成功标志：**规则已保存。使用 Workbench 时，按连接页面提示配置必要来源；你的公网IP变更后，SSH规则也可能需要更新。

### 第5步 解析 inrole.net

**位置：阿里云控制台 → 云解析DNS → inrole.net → 解析设置。执行人：你。**

添加一条A记录：

| 字段 | 填写 |
| --- | --- |
| 记录类型 | A |
| 主机记录 | @ |
| 解析线路 | 默认 |
| 记录值 | 服务器公网IPv4 |
| TTL | 保持默认 |

记录值不加 `https://`、端口或路径。核对已有同名记录，避免旧A记录或CNAME冲突。没有实际可用IPv6就不添加AAAA。先只使用 `inrole.net`，`www` 跳转见附录。[阿里云解析说明](https://help.aliyun.com/zh/dns/pubz-faq-related-to-domain-name-resolution-resolution-records/)

**位置：本机 PowerShell。**

```powershell
nslookup inrole.net
```

**成功标志：**域名解析到服务器公网IP。缓存更新需要时间；看清输出中域名的地址，不把DNS服务器自己的地址误认成网站IP。

### 第6步 进入服务器终端

**位置：阿里云服务器详情 → 远程连接 → Workbench。执行人：你。**

进入后执行：

```bash
whoami
cat /etc/os-release
uname -m
```

确认 Ubuntu 24.04、x86_64。如果当前不是root，执行：

```bash
sudo -i
```

再运行 `whoami`，应显示root。后面服务器命令按root会话编写。Workbench没有sudo权限时，按控制台说明配置自己的登录方式，不要因此重装系统。

```bash
apt-get update
apt-get install -y ca-certificates curl git openssl nano python3 util-linux
timedatectl set-timezone Asia/Shanghai
free -h
df -h /
```

**成功标志：**基础软件安装完成，内存、磁盘与购买配置相符。服务器终端与本机PowerShell是两个不同环境。

### 第7步 安装 Docker

**位置：服务器终端 root。执行人：你。仅适用于新建 Ubuntu 24.04 x86_64。**

已有Docker或其他业务时先核对，不机械覆盖原安装。新服务器依次执行：

```bash
install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
printf '%s\n' 'deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable' > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
```

验证：

```bash
docker run --rm hello-world
docker compose version
```

**成功标志：**看到 Hello from Docker 和 Compose版本。方法参考 [Docker官方安装说明](https://docs.docker.com/engine/install/ubuntu/)。

## 第三部分 部署 InRole 网站

### 第8步 确认最新版代码已经在 GitHub

**位置：本机项目与 GitHub。执行人：维护者，你核对。**

本机目录是 `C:\Users\27251\Desktop\666\inrole`。本地改好之后，应先检查、提交并推送到 GitHub。服务器下载不到尚未推送的修改。

在本机项目目录可运行：

```powershell
npm.cmd run check
git status --short
git log -1 --oneline
```

检查完成不等于自动推送。由维护者确认发布提交已在远端，并把完整Git提交号记入部署记录。不要把本机数据库、账号、余额或 `.env.local` 传到正式环境。

**成功标志：**知道要发布的提交号，GitHub上能看到该版本。

### 第9步 在服务器下载代码

**位置：服务器终端 root。执行人：你。**

```bash
mkdir -p /opt
cd /opt
git clone https://github.com/jasperlvv/InRole.git
cd /opt/InRole
git log -1 --oneline
git rev-parse HEAD
```

**成功标志：**服务器提交号与第8步准备的发布版本一致。如果 `/opt/InRole` 已存在，先检查原内容，不删除重来。

如果仓库私有，配置只读部署密钥后再克隆。可以让维护者协助；不要把令牌放进仓库URL、聊天或截图。你自己的开发者账号和仓库所有权应保留在自己手上。

### 第10步 自动生成生产配置

**位置：服务器终端 root。执行人：你。只在首次安装运行一次。**

```bash
cd /opt/InRole/deploy
python3 - <<'PY'
from pathlib import Path
import os
import secrets
import subprocess

os.umask(0o077)
env_file = Path('.env')
key_file = Path('secrets/backup-key')
if env_file.exists() or key_file.exists():
    raise SystemExit('配置或密钥已经存在，请保留原文件，不要重复初始化。')

commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
values = {'DOMAIN': 'inrole.net', 'INROLE_IMAGE': f'inrole:{commit}'}
for name in ['BOOTSTRAP_DB_PASSWORD', 'MIGRATOR_DB_PASSWORD',
             'APP_DB_PASSWORD', 'SESSION_PASSWORD', 'RATE_LIMIT_SECRET',
             'RECOVERY_CODE_PEPPER']:
    values[name] = secrets.token_urlsafe(32)

with env_file.open('x') as f:
    f.write(''.join(f'{k}={v}\n' for k, v in values.items()))
Path('secrets').mkdir(mode=0o700, exist_ok=True)
with key_file.open('x') as f:
    f.write(secrets.token_urlsafe(48) + '\n')
Path('backups').mkdir(mode=0o700, exist_ok=True)
print('配置与备份密钥已生成，未打印密码。')
PY
docker compose config --quiet
```

**成功标志：**生成成功，Compose校验无错误。不要运行不带 `--quiet` 的配置展开并把输出公开，它可能包含密码。

重要文件是 `deploy/.env` 和 `deploy/secrets/backup-key`。数据库初始化后不要随意重新生成密码；只改 `.env` 不会自动修改数据库里已有的角色密码。第18步单独保存异机副本。

### 第11步 核对运营者与隐私政策

**位置：服务器配置与本地代码。执行人：你提供信息，维护者修改必要代码。**

```bash
cd /opt/InRole/deploy
nano compose.yaml
```

核对 `SITE_OPERATOR`、`SITE_CONTACT_EMAIL`、Caddy的 `CONTACT_EMAIL`，换成实际运营者和能收信的邮箱。当前配置写有 Jasper Lv 和项目邮箱，如果正是你要使用的信息可保留。

隐私政策现有“正式托管地区待确定”“保存期限待确定”等内容，正式开放前要据实补齐。服务器、数据库、媒体及备份放在哪里，保留多久，接入哪些第三方SDK，都要与实际部署一致。纯文本政策正文的修改由维护者在本地完成并推送，不能只改环境变量就认为全部政策已更新。

**成功标志：**联系信息、政策正文和实际配置一致。若维护者新增代码提交，应在构建前核对并切换到新的发布提交。

### 第12步 构建网站镜像

**位置：服务器终端 root。执行人：你。**

确认 `deploy/.env` 中 `INROLE_IMAGE` 对应当前提交：

```bash
cd /opt/InRole
git rev-parse HEAD
grep '^INROLE_IMAGE=' deploy/.env
docker build -t "inrole:$(git rev-parse HEAD)" .
```

本手册使用完整提交号。若第11步换了版本，先用 `nano deploy/.env` 把 `INROLE_IMAGE` 改成对应完整提交号，其他密钥不改。

**成功标志：**镜像构建成功。失败时不继续启动网站。出现 `manifest unknown` 时先核对项目固定镜像标签，不盲目换成latest。

如果内存不足、出现Killed或137，执行 `free -h` 和 `swapon --show`。由维护者检查Swap或使用其他机器构建；4GB内存也不代表每次构建必定够用。不要同时运行多个构建。

### 第13步 启动数据库并迁移

**位置：服务器终端 root。执行人：你。**

```bash
cd /opt/InRole/deploy
docker compose up -d db
docker compose ps
```

等待db显示healthy，再执行：

```bash
docker compose run --rm migrate
```

**成功标志：**迁移完成并出现 `Application grants applied.`。普通应用使用受限数据库账号，迁移账号不传给应用。

失败时停下查看 `docker compose logs --tail=80 db`，不要删除数据库卷来解决。所有 `docker compose` 命令默认在 `/opt/InRole/deploy` 执行。

### 第14步 导入初始人物和分类

**位置：服务器终端 root。执行人：你审核，运行工具。**

先演练，不写入：

```bash
docker compose run --rm migrate node --experimental-strip-types scripts/db/import-catalog.mjs --pack prisma/catalog.json
```

当前可用数据包包含22位人物、9个兴趣、8个话题和对应头像来源。270位候选清单不等于可直接导入的资料包。

核对人物和素材来源后，把下列审核日期、审核人改为实际情况，再正式写入：

```bash
docker compose run --rm migrate node --experimental-strip-types scripts/db/import-catalog.mjs \
  --pack prisma/catalog.json --apply --confirm-reviewed \
  --reviewed-at 2026-11-27 --reviewed-by 你的名字
```

**成功标志：**显示写入完成。重复导入会跳过已有目录项，不用于覆盖已有人工修改。不要使用限定本机开发库的seed脚本强行写正式库。

### 第15步 给上线检查设置临时口令

**位置：服务器终端 root。执行人：你。**

先保存原Caddy配置：

```bash
cd /opt/InRole/deploy
cp -p Caddyfile secrets/Caddyfile.before-preview
docker run --rm -it caddy:2.11.9-alpine caddy hash-password
```

按提示输入一组单独的临时访问密码。保存密码到自己的密码管理器，复制命令输出的哈希值。它与InRole账号密码不同。

运行 `nano Caddyfile`，在 `{$DOMAIN} {` 下一行插入：

```caddy
  basic_auth {
    launch 这里替换成完整密码哈希
  }
```

不要原样保留占位文字，不把明文密码填进这里。

**成功标志：**配置保存。下一步网站启动后先弹出浏览器访问认证窗口，用户名为launch，密码为你刚设置的临时密码。这个口令只供你自行验收，正式开放时移除。

### 第16步 启动应用和 HTTPS

**位置：服务器终端 root。执行人：你。**

```bash
cd /opt/InRole/deploy
docker compose up -d app
docker compose ps
docker compose exec -T app node -e "fetch('http://127.0.0.1:3000/api/ready').then(async r=>{console.log(r.status);console.log(await r.text())})"
```

**成功标志：**内部就绪检查返回200。然后验证并启动Caddy：

```bash
docker compose run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose up -d caddy
docker compose logs --tail=80 caddy
```

在浏览器打开 `https://inrole.net`，输入临时访问口令，再查看网页。Caddy负责自动申请和续期HTTPS证书，通常无需另外购买证书；需要正确DNS和外网可达的80/443。[Caddy自动HTTPS](https://caddyserver.com/docs/automatic-https)

**成功标志：**无证书警告、能通过临时口令进入、首页和人物页正常。根路径 `/` 是正式社区，`/demo` 是独立演示。

### 第17步 创建站长账号

**位置：网站浏览器，然后服务器终端。执行人：你。**

浏览器打开 `https://inrole.net/live/register`，注册自己的ID和密码，完成喜好引导。保存恢复码。

服务器执行，把最后的占位文字换成注册ID：

```bash
cd /opt/InRole/deploy
docker compose run --rm migrate node scripts/db/bootstrap-admin.mjs 你的账号ID
```

旧登录会话会失效。重新登录后进入 `https://inrole.net/live/admin`。

**成功标志：**你能打开“社区管理”，普通测试账号没有管理员权限。这个提权命令首次使用即可，不必每次登录都运行。

## 第四部分 备份 验收 正式开放

### 第18步 做第一份备份并保存到服务器之外

**位置：服务器终端 root。执行人：你。**

备份会短暂停止网站应用。不要同时更新代码、导入数据或手工写数据库。

```bash
cd /opt/InRole/deploy
docker compose build ops
sh backup.sh
ls -lh backups
docker compose ps
```

**成功标志：**生成 `inrole-日期时间.enc`，命令成功，app恢复healthy。备份包含数据库、私人媒体和核对摘要；代码、公共静态素材来自对应Git版本。备份密钥不在加密备份内部。

继续导出最新注销回执。它用于恢复旧备份时避免重新公开后来已注销的数据：

```bash
cd /opt/InRole/deploy
install -d -m 0700 secrets/exports
INROLE_ERASURE_DIR=$(docker volume inspect inrole_erasures --format '{{ .Mountpoint }}')
test -n "$INROLE_ERASURE_DIR" && test -d "$INROLE_ERASURE_DIR" && tar -czf "secrets/exports/erasures-$(date +%Y%m%d%H%M%S).tar.gz" -C "$INROLE_ERASURE_DIR" .
```

这里依赖当前Compose项目名inrole。如果卷不存在，停下检查 `docker volume ls`，不要随意换成其他卷。

**下载方法：**在阿里云Workbench文件管理器中，下载下列内容到自己受保护的电脑存储；若终端连接没有下载入口，可让维护者配置SSH/SCP或受控云存储。先下载成功，再认定已完成异机备份。

- `deploy/backups/` 中最新 `.enc` 文件。
- `deploy/secrets/exports/` 中最新注销回执归档，含私人信息，需加密保管。
- 单独保管 `deploy/.env`、`deploy/secrets/backup-key`，不要与可分享的备份混放。
- 记录代码完整提交号、镜像名与迁移版本。

自己能通过SSH登录时，可按附录A使用SCP下载。上线后应配置定时异机同步备份和注销回执，目标可选自己控制的受限存储。仅有本机定时器不等于已经完成异机同步，也不等于有失败告警。

**成功标志：**在服务器以外能找到备份、密钥、配置和最新回执。丢失备份解密密钥就无法恢复加密文件。

### 第19步 设置每日备份和媒体清理

**位置：服务器终端 root。执行人：你。**

先确认没有按旧教程建立重复cron任务，再创建每日03:30备份：

```bash
cat > /etc/systemd/system/inrole-backup.service <<'EOF'
[Unit]
Description=InRole encrypted backup
After=docker.service
Requires=docker.service
[Service]
Type=oneshot
WorkingDirectory=/opt/InRole/deploy
ExecStart=/bin/sh /opt/InRole/deploy/backup.sh
EOF
cat > /etc/systemd/system/inrole-backup.timer <<'EOF'
[Unit]
Description=Daily InRole backup
[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now inrole-backup.timer
systemctl list-timers inrole-backup.timer
```

清理已注销私人媒体的重试任务：

```bash
cat > /etc/systemd/system/inrole-purge-media.service <<'EOF'
[Unit]
Description=InRole deleted media cleanup
After=docker.service
Requires=docker.service
[Service]
Type=oneshot
WorkingDirectory=/opt/InRole/deploy
ExecStart=/usr/bin/docker compose exec -T app node scripts/ops/purge-media.mjs
EOF
cat > /etc/systemd/system/inrole-purge-media.timer <<'EOF'
[Unit]
Description=Hourly InRole deleted media cleanup
[Timer]
OnCalendar=hourly
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now inrole-purge-media.timer
systemctl start inrole-purge-media.service
systemctl status inrole-purge-media.service --no-pager
```

**成功标志：**定时器可见，手动清理任务退出成功。oneshot完成后显示inactive可能正常，重点看退出码。每天检查备份日志与文件；由维护者补齐异机同步、磁盘监测、失败告警和保存期限策略。

### 第20步 验证备份真的能恢复

**位置：独立恢复目标。执行人：维护者，你核对结果。**

当前工具会新建恢复数据库和独立媒体卷，不覆盖正式库，也不会自动切换网站。

维护者先确认：备份对应密钥正确；最新注销回执齐备；没有并行维护；恢复媒体目标为空且与正式媒体分离。只有确认事实后才使用下面入口，文件名换成实际值：

```bash
cd /opt/InRole/deploy
docker compose run --rm -e ERASURE_JOURNAL_CONFIRMED=yes ops restore inrole-实际备份文件名.enc
```

该确认变量不会自动证明回执最新。恢复目标已有数据时不删除生产卷来重跑；改用新的隔离恢复目标。

**成功标志：**摘要核对通过，并用隔离应用检查账号、帖子、媒体、钱包及已注销内容不可见。恢复库切换成正式库还需针对实际结果编写切换方案；当前没有已验收的一键恢复上线命令。

### 第21步 按清单验收网站

**位置：电脑浏览器、真手机、真实网络。执行人：你。**

- [ ] HTTPS无警告，首页与人物库正常。
- [ ] 注册、登录、退出、改密和恢复码能正常使用。
- [ ] 发一条文字帖、一条带图帖，刷新后仍存在。
- [ ] 更换人物评论，旧内容身份不变化。
- [ ] 点赞、投票、评分、通宝与钱包流水正常。
- [ ] 普通账号不能进入管理后台或改动他人内容。
- [ ] 举报可进入后台，屏蔽有效，违规内容隐藏后直链也不公开。
- [ ] 用专用测试账号验收注销，不能拿站长账号测试注销。
- [ ] 重启应用后原帖子和图片仍可读取；备份完成后再安排服务器重启测试。
- [ ] 手机Wi-Fi和移动流量均检查；大陆与海外网络分别记录实际结果。
- [ ] 隐私政策、联系方式、运营者、托管地区与实际一致。
- [ ] 完成恢复演练与主机外备份；负责人知道告警如何接收。
- [ ] 第2步的首发地区及公开社区要求已落实。

**成功标志：**逐项记下真实结果。HTTP200和容器healthy不能替代真实用户操作验收；没有测试的网络地区继续标未测。

### 第22步 移除临时口令 正式开放

**位置：服务器终端 root。执行人：你，在第21步完成后。**

```bash
cd /opt/InRole/deploy
nano Caddyfile
```

只删除第15步增加的整个 `basic_auth` 块，保留其他内容。然后：

```bash
docker compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
```

**成功标志：**无痕窗口打开 `https://inrole.net` 不再弹临时认证，网站正常。填写上线日期、提交号、镜像、备份位置和验收结果，然后再分享正式网址。

## 第五部分 上线后如何管理内容

### 第23步 熟悉后台与权限

**位置：网站 `https://inrole.net/live/admin`。执行人：你。**

后台当前有“人物与头像”“话题”“申请审核”“举报处理”“账号状态”“操作审计”。它是基础后台，尚不是有全量搜索、批量编辑和任意恢复的完整运营系统。人物和话题列表当前各取前100条，待处理申请和举报各取50条；扩充人物库后需要补充分页或搜索，不能把未显示误认为未入库。

| 需求 | 当前入口 | 是否重新部署 |
| --- | --- | --- |
| 添加或修改人物、设置头像 | 人物与头像 | 不需要 |
| 添加或停用话题 | 话题 | 不需要 |
| 处理人物申请 | 申请审核 | 不需要 |
| 隐藏被举报帖子或评论 | 举报处理 | 不需要 |
| 封禁与解除封禁 | 账号状态 | 不需要 |
| 发布自己的帖子 | 网站前台去发言 | 不需要 |
| 修改页面、增加新功能 | 本地开发后发布 | 需要 |

**成功标志：**知道日常内容修改在哪里操作。管理保存后出现确认窗口时，要填写管理原因并确认，才真正写入。

### 第24步 添加一位人物

**位置：后台 → 人物与头像。执行人：你。**

1. 先搜索现有库，避免重复。
2. 在人物维护表单填写人物ID，例如 `li-bai`。只使用小写字母、数字和短横线；ID一旦作为历史引用使用就不要随意更换。
3. 填名称、简介，选择主要兴趣，勾选启用。
4. 点击保存人物，在确认窗口填写真实管理原因，例如“补充已核对的公共人物资料”，确认。
5. 展开“上传人物头像”，填写同一人物ID，选择图片，填写HTTPS来源网址、原作者和许可说明。
6. 点击上传并设置头像，再完成管理确认。
7. 前往 `/live/people` 搜索人物，并打开前台发帖人物选择器检查。

人物ID只是后台标识，不是用户的个人ID。没有合适授权的图片不要随意上传；可先使用文字占位，之后补齐素材。

**成功标志：**人物页和选角列表均出现，资料与头像来源正确。添加已有ID会更新该人物，要先确认没有填错ID。

### 第25步 修改或停用人物

**位置：后台人物列表。执行人：你。**

展开对应人物，修改名称、简介、主要兴趣，保存并填写原因。要停止新使用，取消“启用”再保存。

**成功标志：**停用人物不再可用于新发言，历史发言保留原人物身份。日常用停用处理，不直接删除数据库人物记录。

### 第26步 处理申请和话题

**位置：后台 → 申请审核或话题。执行人：你。**

人物申请通过前，要先完成第24步维护，或确定库里已有同一人物。在申请中选择关联公共人物，再点通过，填写原因。点通过不会自动生成一套新人物资料。拒绝时同样填写原因。

添加话题时填写话题ID、名称、介绍和启用状态；填写已有话题ID会更新对应话题。保存后确认，并在前台验证。

**成功标志：**申请状态正确，话题可在实际发帖流程中使用。

### 第27步 发布与删除自己的帖子

**位置：网站前台。执行人：你。**

用站长账号或专门的官方运营账号正常发帖，选人物、填写内容、发布。公开显示“人物名称 · @实际账号”，不会伪装成历史人物本人发言。

删除自己帖子使用帖子删除入口，刷新后检查不可公开读取。当前不是完整文章CMS；需要公告、置顶、定时发布或发布后编辑等能力时，先作为新功能开发，不假定现有后台已经提供。

**成功标志：**自己的内容发布或删除正确，未修改其他用户的作者身份。

### 第28步 处理其他人的违规内容

**位置：前台举报 → 后台举报处理。执行人：你。**

1. 先阅读内容和上下文，记录帖子链接与处理原因。
2. 当前基础后台主要从举报进入处理。没有举报记录时，可用管理员账号在前台举报目标内容，再到后台找到记录。
3. 点击隐藏内容，填写原因并确认。
4. 退出登录或用无痕窗口检查原链接，确认内容不公开。
5. 再将举报标记已处理；举报不成立时选择驳回并说明原因。

**“标记已处理”本身不会自动隐藏内容。**当前没有普通后台恢复隐藏内容的入口。误操作应交维护者核对审计后处理，不直接改库。

**成功标志：**违规内容实际不可见，举报处理状态和审计记录正确。管理员隐藏与作者删除不是同一操作，账目记录不能随帖子处理而任意改写。

### 第29步 封禁账号与每日巡查

**位置：后台与服务器。执行人：你。**

账号状态模块可封禁和解除封禁，当前列表是最近100个账号；目标不在列表时，需要维护者补充搜索或受控处理入口，不承诺能在后台搜索全站。不要通过切换人物来判断账号是否同一人，处罚按实际 @账号执行。

每天检查举报、待审核申请、站点能否登录发帖、备份是否成功。服务器可执行：

```bash
cd /opt/InRole/deploy
docker compose ps
df -h /
journalctl -u inrole-backup.service -n 40 --no-pager
ls -lh backups
```

每周检查主机外备份和注销回执；每月检查服务器/域名续费、流量、磁盘、恢复能力与依赖安全更新。后台审计当前显示最近50条，不等于完整审计导出系统。

**成功标志：**有人负责巡查、备份失败能被发现，云账户和网站管理员账户都能找回。

## 第六部分 增加功能与发布更新

### 第30步 先在本地做改动

**位置：本机项目。执行人：维护者开发，你预览。**

你可以提出：“增加关注功能，先在本地完成，我检查后再发布。”完成后检查功能与必要测试，执行项目要求的检查，提交并推送GitHub，记录新的完整提交号。

本机预览地址当前为 `http://localhost:3110`。本地修改、Git提交、GitHub推送和正式部署是不同步骤；尚未配置自动发布。

**成功标志：**本地验收完成，远端有明确发布版本。新增实名、支付、AI、私信或推荐等能力时，还要同步检查权限、隐私和适用发布要求。

### 第31步 构建新版并保留旧版记录

**位置：服务器终端 root。执行人：维护者或你按已确认版本操作。**

```bash
cd /opt/InRole
git status --short
git rev-parse HEAD
grep '^INROLE_IMAGE=' deploy/.env
```

保存旧提交和旧镜像。工作区有未解释改动时先检查，尤其第11步可能改过compose。不得执行 `git reset --hard` 覆盖服务器配置。让维护者审查保留配置后再切换代码。

把下一条命令的占位文字替换成GitHub已有的实际完整提交号：

```bash
git fetch origin
git checkout --detach 新的完整Git提交号
docker build -t "inrole:$(git rev-parse HEAD)" .
```

**成功标志：**新镜像构建成功，旧网站仍在运行。升级后Compose配置有变化时由维护者对照审查，普通应用升级命令不能替代全部基础设施变更。

### 第32步 备份后切换新版本

**位置：服务器终端 root。执行人：维护者或你。**

```bash
cd /opt/InRole/deploy
sh backup.sh
cp -p .env "secrets/env-before-update-$(date +%Y%m%d%H%M%S)"
nano .env
```

只把 `INROLE_IMAGE` 改成 `inrole:新的完整Git提交号`，其余密码不改。校验后进入维护窗口：

```bash
docker compose config --quiet
flock -n .maintenance.lock bash -c '
set -e
docker compose stop --timeout 45 app
docker compose run --rm migrate
docker compose up -d app
'
docker compose ps
```

**成功标志：**迁移成功、app健康，重新检查登录、发帖、媒体、钱包和新增功能。迁移失败时应用可能保持停止；保留日志并让维护者处理，不强行启动不兼容版本。

有数据库结构变更时应先验证旧版与新版的兼容性。回滚镜像不会回滚数据库；旧版本不兼容新数据结构或注销规则时不能直接退回。

### 第33步 网站或更新失败时怎么做

**位置：服务器终端 root。执行人：你先收集，维护者修复。**

```bash
cd /opt/InRole/deploy
docker compose ps
docker compose logs --tail=100 app
docker compose logs --tail=100 caddy
docker compose logs --tail=80 db
df -h /
free -h
```

| 现象 | 优先检查 |
| --- | --- |
| 域名超时 | 公网IP、DNS、云及系统防火墙、服务器状态 |
| HTTPS失败 | A/AAAA记录、80/443、Caddy日志、证书签发限制 |
| 502 | app是否运行、内部就绪、应用与数据库日志 |
| 注册来源不合法 | 是否访问https://inrole.net，与DOMAIN是否一致 |
| 数据库权限错误 | 迁移及权限步骤是否成功 |
| 图片失败 | 媒体卷权限、磁盘空间、应用日志 |
| Docker拉取失败 | 网络、镜像标签是否存在、认证与拉取限制 |
| 磁盘不足 | 数据与备份占用，先有可恢复副本再处理旧文件 |

**不能做的快捷修复：**不运行 `docker compose down -v`，不重装系统，不删除数据库/媒体卷，不把所有权限改成777，不公开 `.env` 或展开的Compose配置。保留错误文字和发生时间，去掉秘密后交维护者排查。

## 第七部分 手机应用开发前准备

### 第34步 先确定发布渠道

**位置：自己的计划和各商店官网。执行人：你。**

| 渠道 | 面向谁 | 额外准备 |
| --- | --- | --- |
| iOS App Store | iPhone用户，按地区分发 | 苹果开发者会员、Mac构建环境、iOS工程 |
| Google Play | 可使用Google Play的安卓用户 | Play开发者账号、Android工程、AAB |
| 大陆安卓商店 | 小米、OPPO、vivo等对应用户 | 各平台账号、App备案和平台所需主体资质 |
| HarmonyOS商店 | 对应HarmonyOS设备 | 按平台要求开发HarmonyOS工程，不能假定APK通用 |

不要把Google Play当作全部大陆安卓分发渠道，也不要把APK网站下载当作已上架商店。可以分阶段选择，但按真实经营地区履行要求，不能通过虚报主体或地区绕过限制。

**成功标志：**列出首发渠道。先检查主体能否申请目标商店，再支付账号费和投入客户端开发。

### 第35步 补齐移动端工程

**位置：本机开发环境。执行人：维护者。当前仍待开发。**

现有Next.js网站包含服务端接口和数据库逻辑，不能把网站目录简单复制进手机。网站服务继续运行在云端，手机端连接正式接口。移动客户端可由开发者采用适合的原生或跨平台方案，必须交付可重复构建的Xcode/Android Studio工程及构建说明。

给维护者的可直接使用任务说明：

> 为InRole建立iOS和Android客户端工程，连接https://inrole.net。保留现有真实账号、选人物发帖、评论、图片、评分和通宝功能；实现移动端安全登录、系统图片选择、分享、返回和断网提示；在客户端验证举报、屏蔽、注销和恢复。不要把数据库迁移凭据或服务器密钥打进安装包。交付真机测试结果、构建方式、签名交接清单及商店资料。

如果使用网页容器，也要处理登录Cookie、精确Origin校验、跨域、附件上传、外链、安全区和原生权限。不能为了接入手机而取消现有Origin或授权检查。

苹果要求App有超出重新包装网站的实际体验，单纯网页套壳存在审核风险；增加某几个按钮也不能保证通过。[苹果审核指南4.2](https://developer.apple.com/app-store/review/guidelines/)

**成功标志：**在真机上安装并完成主要操作，且有可构建工程。未达到这一步，先停在开发阶段，不能直接执行后面的商店上传。

### 第36步 统一名称 标识和素材

**位置：私人发布资料目录。执行人：你提供，维护者制作。**

准备以下资料：

- 应用名称、简短介绍、详细介绍和联系邮箱，按真实用途描述。
- 固定iOS Bundle ID和Android包名，可考虑 `net.inrole.app`，但须先核对可用性；最终值由工程与备案保持一致。
- 图标源文件和各商店要求的导出文件；截图使用真实客户端画面，尺寸以当前后台为准。
- 隐私政策URL `https://inrole.net/privacy`，支持URL可使用实际可联系的页面，例如 `/contact`。
- 账号注销说明URL `https://inrole.net/delete-account`；当前已有页面，但必须部署后验证外部可访问、指引和实际流程有效。
- 专用普通审核账号及可重复操作的说明；不提供站长密码，不把审核账号放在公开手册。
- 实际数据类型、第三方SDK清单、权限清单及保存期限。

**成功标志：**应用内名称、商店名称、包名、签名和备案材料一致。不要为了抢名字反复新建不同包名。

### 第37步 补齐社区与隐私要求

**位置：客户端、后台和政策页面。执行人：维护者落实，你负责持续运营。**

InRole含用户内容。客户端提交前需要验证不当内容过滤、举报入口、及时处理、屏蔽滥用者和公开联系方式。现有代码有部分基础，但“后台能隐藏”不等于已经有完整的发布过滤和持续审核体系。[苹果审核指南1.2](https://developer.apple.com/app-store/review/guidelines/)

账号注销必须在App内能找到。Google Play还要求外部可访问的账号删除资源；已有网页要用真账号实际检查，不能只填写一个没有操作指引的链接。[Google删除要求](https://support.google.com/googleplay/android-developer/answer/13327111)

Google Play社交类应用还需落实儿童安全标准，包括公开反对儿童性虐待与剥削的标准、反馈机制、处置机制和儿童安全联系人，不能因为写“仅成人”就跳过。[Google儿童安全要求](https://support.google.com/googleplay/android-developer/answer/14747720)

截图和介绍应明确人物发言由实际用户扮演，不冒充真人或官方。不要把产品改成匿名随机聊天以图省事。通宝当前不充值、不提现；未来数字付费需另核对各地区商店支付政策，不直接接网页收款链接当作通用方案。

**成功标志：**功能、政策、商店问卷和真实SDK行为一致，且能向审核员演示。

## 第八部分 iOS 上架流程

### 第38步 注册苹果开发者会员

**位置：[Apple Developer](https://developer.apple.com/programs/enroll/)。执行人：你。**

1. 使用自己拥有的Apple账号，开启双重认证。
2. 根据真实情况选择个人或组织。个人开发者的商店销售者信息涉及法定姓名；组织需真实法律实体、授权人及适用的D-U-N-S信息等材料。
3. 按页面完成身份核验、协议和付款。官方费用为每会员年99美元，当地价格以付款页为准。
4. 需要维护者协作时通过团队邀请授权，不交出自己的账号密码。

**成功标志：**会员有效，能进入App Store Connect。会员需续费，不能只购买一次后永久不管。[官方注册说明](https://developer.apple.com/programs/enroll/)

### 第39步 准备 Mac 和签名

**位置：Mac上的Xcode。执行人：维护者，你持有账号。**

需要能运行当前支持Xcode的Mac，本机Windows不能直接运行Xcode；也可使用受控的Mac构建服务，但仍需签名和实际设备测试。

截至本手册核对日期，Apple要求上传构建使用Xcode26或更新版本及iOS26等对应SDK；提交前重新查看当前要求。SDK版本与最低支持的iOS版本不是一回事。[Apple SDK要求](https://developer.apple.com/news/upcoming-requirements/?id=04282026a)

在Xcode中登录团队，配置Bundle ID、自动签名、版本号和构建号。照片等权限说明应描述真实用途；拒绝权限后仍能使用不依赖该权限的功能。

**成功标志：**签名无错误，真iPhone可运行开发版本，工程不含服务器秘密。

### 第40步 创建 App Store 记录

**位置：[App Store Connect](https://appstoreconnect.apple.com/) → 我的App → 新建App。执行人：你或被授权维护者。**

选择iOS，填写名称、主要语言、已注册的Bundle ID和内部SKU。SKU可用自定内部标识，如 `inrole-ios-001`，与Bundle ID是不同字段。

再填写类别、年龄分级问卷、版权、支持URL和隐私政策。App Privacy按实际数据与第三方SDK填写，不能因为没有广告就选择完全不收集数据。[官方流程](https://developer.apple.com/help/app-store-connect/get-started/app-store-connect-workflow/)

**成功标志：**App记录创建成功，Bundle ID与工程相同。

### 第41步 选择地区并处理大陆资料

**位置：App Store Connect → App信息与定价可用范围。执行人：你。**

选择实际计划运营的地区。若在中国大陆App Store分发，按后台提供有效App备案信息及适用行业材料，不把网站域名购买或香港服务器当作App备案替代。

需要的具体字段可能随功能增加；例如未来接入AI生成服务，Apple当前大陆合规信息页还列有模型/算法备案等信息要求，届时单独评估，不把未来AI设想当作现有功能。[Apple地区合规信息](https://developer.apple.com/help/app-store-connect/reference/app-information/app-and-compliance-information/)

**成功标志：**所选地区的必填资料完整。未准备好的地区不虚填，先完成对应准备。

### 第42步 从 Xcode 上传构建

**位置：Mac上的Xcode。执行人：维护者。前提：第35步工程已完成。**

1. 打开项目实际提供的workspace或project，按该项目构建说明安装依赖。
2. 核对Team、Bundle ID、Version和Build；每次上传使用新的Build号。
3. 选择通用iOS设备构建目标，而不是普通模拟器运行目标。
4. 点击Product → Archive。
5. 归档成功后在Organizer选择Distribute App → App Store Connect，按向导上传。
6. 在App Store Connect等待处理完成；失败按上传日志修复。

**成功标志：**App Store Connect出现可选构建。[Apple上传构建说明](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds)

### 第43步 使用 TestFlight 真机测试

**位置：App Store Connect → TestFlight，测试者iPhone上的TestFlight。执行人：维护者与真实测试者。**

先邀请有权限的内部测试者；外部测试按后台提交必要测试资料与Beta审核。TestFlight测试通过不代表正式上架审核已通过。

测试至少覆盖：首次安装、登录恢复、选人物发帖、图片上传、断网重试、后台切回、举报、屏蔽、注销、外链和不同字体大小。测试账号数据与正式用户数据要明确区分。

**成功标志：**真实设备主要流程可重复完成，问题修复后重新上传构建并复测。

### 第44步 填完资料并提交苹果审核

**位置：App Store Connect → 对应App版本。执行人：你与维护者。**

1. 上传真实客户端截图，填写介绍、关键词、支持与隐私链接。
2. 选择已测试构建，完成年龄分级、隐私、加密出口及适用合规问卷；加密问题由维护者按实际使用判断。
3. 在审核信息填写专用账号、密码、操作步骤和可联系人员。
4. 说明选人物发帖、举报、屏蔽、注销等入口，说明通宝当前不充值不提现。
5. 确保正式服务正常，不在审核时保留第15步临时HTTP口令，或遗漏访问说明。
6. 新手建议选手动发布，再提交审核。

审核说明可按实际修改：

> InRole是由真实用户选择公共人物进行发言的社区。审核账号已在专用审核信息中提供。登录后可选人物发布内容；内容可举报，用户可屏蔽，账号可在隐私与账号中注销。通宝目前仅用于站内互动，无充值和提现。支持联系方式见提供的支持页面。

**成功标志：**状态进入审核流程。被拒时根据具体条款修复，在回复中写清修改和测试路径；不要只重复提交同一个包。

### 第45步 发布和更新 iOS

**位置：App Store Connect。执行人：你。**

审核通过后按所选方式发布，等待商店处理，使用目标地区的真实设备检查能否搜索、下载安装和登录。记录版本、Build、发布时间和审核结果。

以后客户端改动需要提高版本/Build、上传、测试和送审。服务端或内容更新可独立发布，但不能用远端更新隐藏或绕过应审核的功能；同时维护老客户端接口兼容。

**成功标志：**目标地区商店真实可下载，安装后的主要功能正常。审核通过不等于每个地区已立刻展示。

## 第九部分 Android 上架流程

### 第46步 准备签名和正式 Android 包

**位置：Android Studio。执行人：维护者，你负责保管签名。前提：第35步工程已完成。**

1. 打开实际Android工程，等待Gradle同步，按项目说明构建。
2. 确认正式包名、versionName和递增的versionCode。
3. 生成正式签名密钥库，保存密钥文件、alias和密码的受保护副本；不使用debug签名发布。
4. Build菜单中选择生成签名App Bundle或APK的向导，不同Studio版本菜单位置可能不同。
5. Google Play通常提交AAB；按大陆目标商店要求生成APK或其支持格式。
6. 选release构建，输出并记录文件路径。安装包里不得包含数据库或服务器密钥。

截至核对日期，Google Play普通手机新App和更新要求target Android16 API36或更高；正式提交前再核对。包含原生库时还需检查16KB页大小等当前兼容要求，由维护者测试。[Google目标API要求](https://support.google.com/googleplay/android-developer/answer/11926878) [Android签名发布向导](https://developer.android.com/build/build-for-release) [16KB支持](https://developer.android.com/guide/practices/page-sizes)

Google Play的上传密钥和应用签名密钥可能不同。若要跨商店让同包名互相覆盖升级，提前设计并保持应用签名证书一致；否则明确各渠道包名和升级路径，不上传后才处理冲突。

**成功标志：**正式签名包可以在真机安装和升级；AAB通过商店测试轨道安装，不能直接当APK点开。

### 第47步 注册 Google Play 开发者账号

**位置：[Google Play Console](https://play.google.com/console/)。执行人：你。**

1. 用自己拥有的Google账号注册。
2. 按真实情况选择个人或组织；组织按平台要求提供D-U-N-S等信息，不能借用他人主体。
3. 完成身份、联系方式和所需设备验证。
4. 官方注册费为一次性25美元，实际支付方式以后台为准。

**成功标志：**账号验证完成，能创建App。[Google注册说明](https://support.google.com/googleplay/android-developer/answer/6112435)

### 第48步 创建 Google Play 应用并填写资料

**位置：Play Console → 所有应用 → 创建应用。执行人：你与维护者。**

填写名称、默认语言、应用类型、免费或付费、联系信息。完成主商店详情、图标、截图和后台要求的宣传素材。

在App内容相关页面逐项完成：应用访问说明与审核账号、内容分级、目标受众、广告声明、数据安全、隐私政策、账号删除链接、社交应用适用的儿童安全声明等。根据实际SDK和用途回答，不随意全选“否”。

**成功标志：**控制台要求的设置项无遗漏，链接从外部网络可打开。

### 第49步 上传 AAB 并进行内部测试

**位置：Play Console → 测试 → 内部测试。执行人：维护者和真实测试者。**

上传签名release AAB，按向导设置Play App Signing。记录上传证书和应用签名证书；备案、第三方登录或推送使用哪份证书，要按真实分发包核对。

添加测试者，用对应Google账号接受测试，通过测试链接安装。完成与iOS相同的核心流程，并检查Android返回键、系统照片选择、权限拒绝、分享和低网速行为。查看预发布报告和崩溃结果。

**成功标志：**从Play安装成功，测试有记录。内部测试不等于已满足新个人账号的正式发布要求。

### 第50步 完成适用的封闭测试

**位置：Play Console → 封闭测试。执行人：你招募真实测试者。**

Google当前对2023年11月13日之后创建的个人开发者账号，要求至少12位测试者连续选择加入封闭测试至少14天。达到条件后还需申请生产访问权限，并回答实际测试与改进情况；并不是14天到期自动上架。[Google官方测试要求](https://support.google.com/googleplay/android-developer/answer/14151465)

创建封闭测试轨道、上传版本、添加测试者并发送加入链接。保留反馈和修复记录，不用虚假测试或承诺包过的服务替代。

**成功标志：**控制台认定满足测试条件，并批准生产发布权限。组织账号的要求以实际后台为准，不机械套用个人账号规则。

### 第51步 提交 Google Play 正式版

**位置：Play Console → 正式版。执行人：你与维护者。**

选择实际分发国家地区，核对所有声明，创建正式发布、上传或提升已测试构建，填写版本说明并送审。使用可控发布选项，在审核完成后确认发布时间。

**成功标志：**发布后使用目标地区真实账号下载安装，登录、发帖和图片正常。查看崩溃和用户反馈，必要时停止分阶段发布；这不会自动回滚数据库或替用户卸载版本。

### 第52步 先核对大陆安卓商店的主体资格

**位置：你选定商店的开发者平台。执行人：你。**

先选一家符合主体资格的商店，不用同时注册所有平台。不同商店对企业、个人、社交类别、版权和安全评估要求不同。

截至核对日期，小米当前注册标准写明暂不接受个人开发者账号申请；旧版页面可能仍描述个人注册，以当前标准和平台确认为准。InRole属于用户互动社区，需根据实际功能核对资质，不只看你选择的分类。[小米当前注册标准](https://dev.mi.com/distribute/doc/details?pId=1731) [上架要求](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=1322)

可用官方入口：[小米](https://dev.mi.com/) [OPPO](https://open.oppomobile.com/) [vivo](https://dev.vivo.com.cn/) [华为](https://developer.huawei.com/consumer/cn/)。先在平台支持处确认当前主体能否发布这类产品，再安排材料和开发投入。

**成功标志：**目标平台书面或控制台确认你的主体与类别可申请。没有企业主体而平台要求企业时，先办理真实主体或选择实际符合资格的渠道，不借用资质。

### 第53步 办理 App 备案及平台材料

**位置：实际接入服务商备案系统与商店后台。执行人：你，维护者提供技术信息。**

网站ICP备案与App备案是不同事项；已有域名不等于App已备案。香港服务器不能直接按内地可备案实例申请阿里云备案服务码。先向实际接入商确认受理路径，若需要调整资源，由维护者评估迁移；不要为取得备案号随便填写不实际使用的服务器。

一般流程：

1. 确定应用名称、真实主办者和实际服务范围。
2. 维护者提供Android包名、正式应用签名公钥和证书指纹；iOS按要求提供Bundle ID等特征信息。以实际发布签名为准，不用debug证书。
3. 通过实际接入商提交主体、负责人、域名、接入与App资料。
4. 按要求完成核验、补充材料和审核。
5. 获得编号后在App内规定位置展示，并填写商店备案字段。
6. 根据平台与类别提供版权证明、软著或其他适用证明、实际需要的行业或安全评估材料；并非所有渠道都只需一份相同清单。

App名称、备案、商店资料、版权材料、包名和签名应一致。备案审批与商店审核分开计算，不承诺固定几天完成。[阿里云App备案FAQ](https://help.aliyun.com/zh/icp-filing/basic-icp-service/support/basics-about-icp-filling-for-apps) [操作入门](https://help.aliyun.com/zh/icp-filing/basic-icp-service/getting-started/quick-sta-rt-for-icp-filing-for-personal-app) [小米名称与备案指引](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=1796)

**成功标志：**App备案和平台实际要求的资料齐备，编号可核验，技术特征对应真实发布包。

### 第54步 提交大陆安卓商店

**位置：选定平台 → 应用管理 → 创建或发布应用。执行人：你与维护者。**

1. 完成开发者主体认证，创建应用，选正确类别。
2. 上传该渠道要求的正式签名包；通常是APK，以后台为准。
3. 填应用名称、版本、介绍、图标、截图、支持与隐私链接、权限说明、备案和资质。
4. 提供可使用的审核账号和实际操作步骤。
5. 在真机检查首次启动隐私提示、拒绝非必要权限、注销、举报、屏蔽；第三方SDK不能在需要同意前违规启动。
6. 提交审核，根据驳回项修复，增加versionCode后重新生成包；不要只修改描述掩盖实际行为。
7. 通过后在对应商店下载安装，并验证后续覆盖升级。

**成功标志：**目标商店可下载且功能正常。软件著作权、备案或别家上架成功，都不代表本商店必定通过。HarmonyOS原生分发另按平台工程和包体要求处理，Android APK不能直接视为HarmonyOS原生包。[华为分发入口](https://developer.huawei.com/consumer/cn/agconnect/distribute)

## 第十部分 手机端上线后如何维护

### 第55步 区分内容更新 服务端更新和安装包更新

**位置：后台、服务器、各商店。执行人：你与维护者。**

| 修改内容 | 正常发布位置 | 通常是否商店送审 |
| --- | --- | --- |
| 添加人物、管理帖子与话题 | 网站后台，客户端读取服务端数据 | 通常不需重新发包，仍遵守内容与地区规则 |
| 修复服务端接口、数据库业务 | 服务器发布，保留客户端兼容 | 通常不需发包，不可借此绕过审核 |
| 改手机导航、权限、SDK、原生能力 | 重新构建手机App | 需要按商店规则更新审核 |
| 新增付费、AI、私信等核心功能 | 客户端和服务端一起评估 | 另核对审核、隐私、支付与地区要求 |

商店发布后，老版本还可能继续使用。服务端不能只支持最新包。每次记录：服务端提交号、iOS版本和Build、Android版本和versionCode、包名与证书指纹、分发地区、审核结果。

**成功标志：**知道每次改动发到哪里，不把更新网页当作所有手机包已升级。

### 第56步 每次手机更新都做一次小验收

**位置：真机和商店后台。执行人：你。**

- [ ] 新装和覆盖升级都能正常打开，登录状态按设计处理。
- [ ] 原账号、帖子、人物和通宝数据保持一致。
- [ ] 发帖、图片、举报、屏蔽和注销仍正常。
- [ ] 拒绝权限、断网、慢网、系统返回与后台恢复可用。
- [ ] 商店截图和隐私声明与新版一致，审核账号仍可登录。
- [ ] 签名和包名正确，构建号递增，正式包没有调试入口或秘密。
- [ ] 有回退/暂停发布方案，服务端兼容仍在使用的老客户端。

**成功标志：**在真正分发渠道安装后检查通过，不只是在开发机运行成功。

## 附录A 从 Windows 保存服务器备份

仅在你已经配置SSH登录时使用。可以先在本机PowerShell生成专用密钥；已有同名密钥就保留，不覆盖：

```powershell
Test-Path "$env:USERPROFILE\.ssh\inrole_server"
```

结果为False时才生成：

```powershell
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\inrole_server" -C "inrole-server"
Get-Content "$env:USERPROFILE\.ssh\inrole_server.pub"
```

按阿里云控制台方式将公钥绑定到实际SSH账户；私钥不上传。用正确的用户名和IP连接，首次连接先核对主机指纹：

```powershell
ssh -i "$env:USERPROFILE\.ssh\inrole_server" 你的SSH用户名@你的服务器IP
```

下面以非root登录账户也能下载为例。在服务器root会话执行，先替换用户名并核对家目录，不对空变量继续：

```bash
INROLE_EXPORT_USER='这里替换成实际SSH登录用户名'
id "$INROLE_EXPORT_USER"
INROLE_EXPORT_HOME=$(getent passwd "$INROLE_EXPORT_USER" | cut -d: -f6)
printf '%s\n' "$INROLE_EXPORT_HOME"
```

显示实际账户家目录，例如 `/home/ubuntu` 或 `/root`，确认后准备导出。文件名由第18步输出取得：

```bash
install -d -m 0700 -o "$INROLE_EXPORT_USER" -g "$(id -gn "$INROLE_EXPORT_USER")" "$INROLE_EXPORT_HOME/inrole-exports"
install -m 0600 -o "$INROLE_EXPORT_USER" -g "$(id -gn "$INROLE_EXPORT_USER")" /opt/InRole/deploy/backups/inrole-实际文件名.enc "$INROLE_EXPORT_HOME/inrole-exports/"
install -m 0600 -o "$INROLE_EXPORT_USER" -g "$(id -gn "$INROLE_EXPORT_USER")" /opt/InRole/deploy/secrets/exports/erasures-实际文件名.tar.gz "$INROLE_EXPORT_HOME/inrole-exports/"
install -m 0600 -o "$INROLE_EXPORT_USER" -g "$(id -gn "$INROLE_EXPORT_USER")" /opt/InRole/deploy/.env "$INROLE_EXPORT_HOME/inrole-exports/production.env"
install -m 0600 -o "$INROLE_EXPORT_USER" -g "$(id -gn "$INROLE_EXPORT_USER")" /opt/InRole/deploy/secrets/backup-key "$INROLE_EXPORT_HOME/inrole-exports/backup-key"
```

本机PowerShell按真实路径分别下载。下面目标文件夹要换成你自己的加密或受保护目录，源路径换成上面真实家目录：

```powershell
scp -i "$env:USERPROFILE\.ssh\inrole_server" 你的SSH用户名@你的服务器IP:/实际家目录/inrole-exports/inrole-实际文件名.enc "你的受保护目录\"
scp -i "$env:USERPROFILE\.ssh\inrole_server" 你的SSH用户名@你的服务器IP:/实际家目录/inrole-exports/erasures-实际文件名.tar.gz "你的受保护目录\"
scp -i "$env:USERPROFILE\.ssh\inrole_server" 你的SSH用户名@你的服务器IP:/实际家目录/inrole-exports/production.env "你的单独加密目录\"
scp -i "$env:USERPROFILE\.ssh\inrole_server" 你的SSH用户名@你的服务器IP:/实际家目录/inrole-exports/backup-key "你的单独加密目录\"
```

用本机 `Get-FileHash -Algorithm SHA256 -LiteralPath '实际下载文件路径'` 与服务器 `sha256sum 实际源文件路径` 比对。确认下载完整、受保护后，仅清理导出目录中的配置副本，保留正式原件：

```bash
rm -- "$INROLE_EXPORT_HOME/inrole-exports/production.env" "$INROLE_EXPORT_HOME/inrole-exports/backup-key"
```

不要删除 `/opt/InRole/deploy/.env` 或正式备份密钥。回执导出包含私人信息，也按同等要求保管。以后让维护者落实自动异机同步，手动下载只是初期操作，不是完整持续灾备。

## 附录B 配置 www 跳转

只有需要 `www.inrole.net` 时再做。阿里云DNS增加A记录，主机记录填www，记录值填同一公网IPv4。待解析生效后，在Caddyfile末尾另加：

```caddy
www.inrole.net {
  redir https://inrole.net{uri} permanent
}
```

验证并重载Caddy，浏览器打开 `https://www.inrole.net` 应跳转到不带www的地址。正式 `DOMAIN` 仍保持inrole.net，避免登录Origin不一致。以后更新代码时保留并审查这份服务器配置差异。

## 附录C 需要谁完成

| 工作 | 你负责 | 维护者负责 |
| --- | --- | --- |
| 网站上线 | 购买资源、填写真实信息、核验效果 | 配置排错、发布检查与必要修复 |
| 内容运营 | 添加人物、处理举报、回复反馈 | 补充后台搜索、批量能力等功能 |
| 功能开发 | 提需求、预览验收 | 写代码、测试、迁移与部署 |
| 备案和商店账号 | 真实主体、核验、费用、材料与账号所有权 | 提供包名、签名等技术信息 |
| 手机App | 选择渠道、准备资料、真机验收 | 建立工程、适配、签名构建与修复 |
| 持续运行 | 续费、巡查、响应告警 | 备份恢复、监控、兼容和安全维护 |

## 官方入口与核对日期

本手册在2026年11月27日核对项目文件与下列官方材料。价格、SDK、测试和资质政策会更新，正式提交前再次打开对应官方页。

- [阿里云控制台](https://home.console.aliyun.com/)
- [阿里云防火墙说明](https://help.aliyun.com/zh/simple-application-server/user-guide/manage-the-firewall-of-a-server)
- [阿里云DNS记录说明](https://help.aliyun.com/zh/dns/pubz-faq-related-to-domain-name-resolution-resolution-records/)
- [阿里云备案流程](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/icp-filing-application-overview)
- [阿里云App备案FAQ](https://help.aliyun.com/zh/icp-filing/basic-icp-service/support/basics-about-icp-filling-for-apps)
- [Docker安装说明](https://docs.docker.com/engine/install/ubuntu/)
- [Caddy自动HTTPS](https://caddyserver.com/docs/automatic-https)
- [网信办跟帖评论规定](https://www.cac.gov.cn/2022-11/16/c_1670253725725039.htm)
- [Apple会员注册](https://developer.apple.com/programs/enroll/)
- [Apple审核指南](https://developer.apple.com/app-store/review/guidelines/)
- [Apple上传构建](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds)
- [Apple SDK要求](https://developer.apple.com/news/upcoming-requirements/?id=04282026a)
- [Apple大陆及其他合规信息](https://developer.apple.com/help/app-store-connect/reference/app-information/app-and-compliance-information/)
- [Google开发者账号](https://support.google.com/googleplay/android-developer/answer/6112435)
- [Google个人账号测试要求](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Google账号删除要求](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Google儿童安全要求](https://support.google.com/googleplay/android-developer/answer/14747720)
- [Google目标API要求](https://support.google.com/googleplay/android-developer/answer/11926878)
- [Android签名构建说明](https://developer.android.com/build/build-for-release)
- [Android 16KB页大小](https://developer.android.com/guide/practices/page-sizes)
- [小米开发者注册标准](https://dev.mi.com/distribute/doc/details?pId=1731)
- [小米上架要求](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=1322)
- [小米App备案名称规则](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=1796)
- [华为分发服务](https://developer.huawei.com/consumer/cn/agconnect/distribute)

## 你的最终进度记录

- [ ] 域名实名、持有权和续费信息已确认。
- [ ] 服务器购买、端口、DNS和SSH维护方式已确认。
- [ ] 正式提交、镜像、迁移、公共目录和管理员已就绪。
- [ ] HTTPS、真实用户流程、真手机和跨网络已检查。
- [ ] 密钥、加密备份、最新注销回执有异机副本，恢复已演练。
- [ ] 公开条件、政策与联系方式已落实，临时口令已按计划移除。
- [ ] 后台添加人物、举报隐藏、账号管理已实际操作。
- [ ] 发布更新、维护和告警负责人已确定。
- [ ] 移动端工程已开发并在真机验证，尚未完成则不标上架就绪。
- [ ] 对应商店账号、主体、备案与隐私等材料已按实际渠道完成。
- [ ] iOS已通过审核并在目标地区安装验证，或明确暂不发布。
- [ ] Google Play已完成适用测试与审核并验证，或明确暂不发布。
- [ ] 选定大陆安卓渠道已通过审核并验证，或明确暂不发布。

上线日期：________　网站提交号：________　镜像：________

主机外备份位置：________　管理员ID：________　维护负责人：________

iOS版本与Build：________　Android版本与versionCode：________

未完成事项及原因：________________________________________________
