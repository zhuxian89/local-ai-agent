package app

import (
	"context"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"mindfs/server/internal/agent"
	"mindfs/server/internal/api"
	"mindfs/server/internal/backend"
	"mindfs/server/internal/barknotify"
	"mindfs/server/internal/collab"
	"mindfs/server/internal/e2ee"
	"mindfs/server/internal/fs"
	"mindfs/server/internal/githubimport"
	"mindfs/server/internal/gitview"
	"mindfs/server/internal/kanban"
	"mindfs/server/internal/notifyscript"
	"mindfs/server/internal/preferences"
	"mindfs/server/internal/relay"
	"mindfs/server/internal/scheduled"
	"mindfs/server/internal/tlsutil"
	"mindfs/server/internal/webpush"
)

const staticDirEnvKey = "MINDFS_STATIC_DIR"
const externalProjectDiscoveryInterval = time.Minute
const hostedAgentsRefreshInterval = 10 * time.Minute

type StartOptions struct {
	// LocalOnly is used by the IntelliJ host. Agent networking remains available.
	LocalOnly       bool
	SharedCore      bool
	ControlDir      string
	ProjectRoot     string
	AccessToken     string
	OnReady         func(address, rootID string) error
	NoRelayer       bool
	RelayBaseURL    string
	Version         string
	Args            []string
	AgentConfigPath string
	E2EEConfig      E2EEConfig
	WebPushEnabled  bool
	NotifyScript    string
	UseTLS          bool
	CertFile        string
	KeyFile         string
}

type E2EEConfig struct {
	Enabled       bool
	NodeID        string
	PairingSecret string
}

type E2EEEnsureResult struct {
	Config    E2EEConfig
	Generated bool
}

func EnsureE2EEConfig(enabled bool) (E2EEEnsureResult, error) {
	result, err := e2ee.EnsureConfig(enabled)
	if err != nil {
		return E2EEEnsureResult{}, err
	}
	return E2EEEnsureResult{
		Config: E2EEConfig{
			Enabled:       result.Config.Enabled,
			NodeID:        result.Config.NodeID,
			PairingSecret: result.Config.PairingSecret,
		},
		Generated: result.Generated,
	}, nil
}

// Start boots the HTTP/WS server.
func Start(ctx context.Context, addr string, opts StartOptions) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	privateLocal := opts.LocalOnly || opts.SharedCore
	if opts.SharedCore {
		host, _, err := net.SplitHostPort(addr)
		if err != nil || host != "127.0.0.1" || len(opts.AccessToken) < 32 || opts.ControlDir == "" {
			return fmt.Errorf("standalone backend requires loopback binding, a private token and a control directory")
		}
		opts.E2EEConfig = E2EEConfig{}
	}
	if opts.LocalOnly {
		if err := validateLocalOptions(addr, opts); err != nil {
			return err
		}
		opts.NoRelayer = true
		opts.WebPushEnabled = false
		opts.E2EEConfig = E2EEConfig{}
	}
	registry, err := fs.NewDefaultRegistry()
	if err != nil {
		return err
	}
	// The IDE host selects the only managed root. Discard stale registrations
	// from previous runtime versions before starting schedulers or Agent probes.
	if !opts.LocalOnly {
		if err := registry.Load(); err != nil {
			return err
		}
	}
	var standaloneHistory *standaloneMigration
	if opts.SharedCore {
		standaloneHistory, err = migrateStandaloneProjects(opts.ControlDir, registry)
		if err != nil {
			return err
		}
	}
	prefs, prefsErr := preferences.NewStore()
	if prefsErr != nil {
		log.Printf("[preferences] init.error err=%v", prefsErr)
	}
	rootID := ""
	if opts.ProjectRoot != "" {
		location := fs.MetaLocationProject
		if opts.SharedCore {
			location, err = fs.MetaLocationForNewRoot(opts.ProjectRoot, location)
			if err != nil {
				return err
			}
		}
		var root fs.RootInfo
		if opts.LocalOnly {
			root, err = registerEmbeddedProject(registry, opts.ProjectRoot)
		} else {
			root, err = registry.UpsertWithMetaLocation(opts.ProjectRoot, location)
		}
		if err != nil {
			return err
		}
		rootID = root.ID
	}
	if !opts.LocalOnly {
		autoAddExternalProjectRoots(registry, prefs)
		startExternalProjectDiscoveryLoop(ctx, registry, prefs)
	}

	agentConfig, err := agent.LoadConfigWithExtra(opts.AgentConfigPath)
	if err != nil {
		return err
	}
	relayBaseURL := opts.RelayBaseURL
	if relayBaseURL == "" {
		relayBaseURL = agentConfig.RelayBaseURL
	}
	// The service's PATH is a snapshot from when it was installed; Agent installers use per-user
	// directories that are often missing from it. A failure here only means detection and launches
	// rely on the PATH as it is, so it must not stop the backend.
	if err := agent.AddUserBinDirsToPath(); err != nil {
		log.Printf("[agent] could not add per-user bin directories to PATH: %v", err)
	}
	agentPool := agent.NewPool(agentConfig)
	var services *api.AppContext
	defer func() {
		agentPool.CloseAll()
		if services != nil {
			for _, root := range services.ListRoots() {
				services.ReleaseRootResources(root.ID)
			}
		}
	}()
	agentProber := agent.NewProber(&agentConfig, agentPool, 5*time.Minute)
	agentProber.Start(ctx)
	defer agentProber.Stop()
	if !opts.LocalOnly {
		startHostedAgentConfigLoop(ctx, relayBaseURL, agentConfig, agentPool, agentProber)
	}
	agentPool.StartIdleReleaseLoop(ctx, func() time.Duration {
		hours := preferences.DefaultIdleSessionResourceReleaseHours
		if prefs != nil {
			hours = prefs.IdleSessionResourceReleaseHours()
		}
		return time.Duration(hours) * time.Hour
	})
	barkService, err := barknotify.NewService()
	if err != nil {
		log.Printf("[bark] init.error err=%v", err)
	}
	webPushStore, err := webpush.NewStore()
	if err != nil {
		log.Printf("[webpush] init.error err=%v", err)
	}
	webPushConfig, err := webpush.EnsureConfig(opts.WebPushEnabled)
	if err != nil {
		log.Printf("[webpush] config.error err=%v", err)
	}
	services = &api.AppContext{
		ProjectLocked: opts.LocalOnly,
		Dirs:          registry,
		Agents:        agentPool,
		Prober:        agentProber,
		Prefs:         prefs,
		E2EE: e2ee.NewManager(e2ee.Config{
			Enabled:       opts.E2EEConfig.Enabled,
			NodeID:        opts.E2EEConfig.NodeID,
			PairingSecret: opts.E2EEConfig.PairingSecret,
		}),
		WebPush: webpush.NewService(webPushConfig, webPushStore),
		Notify:  notifyscript.NewService(notifyscript.Config{Script: opts.NotifyScript}),
		Bark:    barkService,
	}
	wsHandler := &api.WSHandler{AppContext: services}
	if err = wsHandler.InitDevices(ctx); err != nil {
		return fmt.Errorf("device collaboration: %w", err)
	}
	defer services.Devices.Close()
	services.Scheduled = scheduled.NewService(services, services)
	services.Scheduled.Start(ctx)
	taskTemplates, err := kanban.NewTemplateStore()
	if err != nil {
		return err
	}
	services.Kanban = kanban.NewService(taskTemplates, services)
	services.Kanban.SetRunner(services)
	collabTemplates, err := collab.NewTemplateStore()
	if err != nil {
		return err
	}
	services.Collab = collab.NewService(collabTemplates, services)
	githubImportSvc, err := githubimport.NewService(services)
	if err != nil {
		return err
	}
	services.GitHub = githubImportSvc
	httpHandler := &api.HTTPHandler{
		AppContext: services,
		StaticDir:  resolveStaticDir(),
		Version:    opts.Version,
		Standalone: opts.SharedCore,
	}

	mux := http.NewServeMux()
	mux.Handle("/", httpHandler.Routes())
	mux.Handle("/ws", wsHandler)
	if opts.SharedCore {
		mux.Handle("/p/", standaloneHistory.projectLinks(registry))
	}

	var handler http.Handler = api.LoggingMiddleware(api.CORSMiddleware(mux))
	if opts.LocalOnly {
		handler = localAccessMiddleware(opts.AccessToken, rootID, api.LocalIDEAccess(api.LoggingMiddleware(mux)))
	} else if opts.SharedCore {
		handler = standaloneAccess(opts.AccessToken, services, api.LocalIDEAccess(api.LoggingMiddleware(mux)))
	}

	server := &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
	}
	listener, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	defer listener.Close()
	localCLIToken, err := EnsureLocalCLIToken(addr)
	if err != nil {
		return err
	}
	httpHandler.LocalCLIToken = localCLIToken
	httpHandler.LocalAccessToken = opts.AccessToken

	relayAddr := listener.Addr().String()
	var remoteListener net.Listener
	if privateLocal {
		remoteListener, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			return err
		}
		defer remoteListener.Close()
		relayAddr = remoteListener.Addr().String()
	}
	var relayMgr *relay.Manager
	var remoteHandler http.Handler
	if !opts.SharedCore {
		relayMgr, err = relay.NewManager(relayAddr, opts.NoRelayer, relayBaseURL, opts.UseTLS && !privateLocal)
		if err != nil {
			return err
		}
		services.Relay = relayMgr
		services.RelayTips = relay.NewTipsService(relayMgr)
		if err := relayMgr.Start(ctx); err != nil {
			return err
		}
		defer relayMgr.SetEnabled(false)
		remoteHandler = remoteAccessMiddleware(relayMgr, mux)
	}
	var sharedControl *remoteHostControl
	if opts.SharedCore {
		httpHandler.RelayStatus = coreRelayStatus(opts.ControlDir)
		control := coreRemoteControl(opts.ControlDir, services)
		mux.Handle("/api/idea/remote", control)
		mux.Handle("/api/idea/remote/", control)
		mux.Handle("/control/", &standaloneControl{services: services, token: opts.AccessToken, address: "http://" + listener.Addr().String(), version: opts.Version, stop: cancel})
		remoteHandler = coreRemoteAccess(opts.AccessToken, mux)
		if err := backend.PublishCore(opts.ControlDir, listener.Addr().String(), relayAddr, opts.AccessToken); err != nil {
			return err
		}
		defer os.Remove(filepath.Join(opts.ControlDir, "core.json"))
		defer services.GetSessionStreamHub().CloseClients()
	}
	if opts.LocalOnly {
		var management http.Handler
		control, controlErr := newRemoteAccessControl(relayMgr, services)
		if controlErr == nil {
			management = control
			if hostDir := os.Getenv("IDE_AGENT_REMOTE_HOST_DIR"); hostDir != "" {
				sharedControl, controlErr = newRemoteHostControl(control, hostDir, opts.ProjectRoot, "http://"+relayAddr)
				if controlErr == nil {
					management = sharedControl
					services.Devices.Route = func() string {
						route := sharedControl.route.Load().(remoteProjectRoute)
						if !route.Active {
							return ""
						}
						return route.ID
					}
					remoteHandler = sharedControl.middleware(mux)
				}
			}
		}
		if controlErr != nil {
			// A broken remote-only configuration must not take down local Agent work.
			// Expose the failure in its own management endpoint and close remote entry.
			_ = relayMgr.SetEnabled(false)
			sharedControl = nil
			management = remoteConfigurationError(controlErr)
			remoteHandler = remoteConfigurationError(controlErr)
		}
		mux.Handle("/api/idea/remote", management)
		mux.Handle("/api/idea/remote/", management)
		defer services.GetSessionStreamHub().CloseRemoteClients()
	}

	if remoteListener != nil {
		remoteServer := &http.Server{Handler: remoteHandler, ReadHeaderTimeout: 5 * time.Second}
		defer remoteServer.Close()
		go func() {
			if err := remoteServer.Serve(remoteListener); err != nil && err != http.ErrServerClosed {
				log.Printf("[remote] listener stopped: %v", err)
			}
		}()
	}
	if sharedControl != nil {
		remoteCtx, cancelRemote := context.WithCancel(ctx)
		sharedControl.start(remoteCtx)
		defer func() { cancelRemote(); sharedControl.close() }()
	}

	if services.RelayTips != nil {
		services.RelayTips.Start(ctx)
	}
	for _, root := range services.ListRoots() {
		services.Kanban.Schedule(root.ID)
	}
	if opts.OnReady != nil {
		if err := opts.OnReady(listener.Addr().String(), rootID); err != nil {
			return err
		}
	}

	shutdownDone := make(chan struct{})
	go func() {
		defer close(shutdownDone)
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			server.Close()
		}
	}()

	if services.E2EE != nil {
		services.E2EE.StartCleanup(ctx.Done())
	}

	if opts.UseTLS {
		err = server.ServeTLS(listener, opts.CertFile, opts.KeyFile)
	} else {
		err = server.Serve(listener)
	}
	cancel()
	<-shutdownDone
	return err
}

func startHostedAgentConfigLoop(ctx context.Context, relayBaseURL string, localConfig agent.Config, pool *agent.Pool, prober *agent.Prober) {
	endpoint, err := hostedAgentsURL(relayBaseURL)
	if err != nil {
		log.Printf("[agents/hosted] disabled invalid_relay_base_url=%q err=%v", relayBaseURL, err)
		return
	}
	go func() {
		refresh := func() {
			merged, err := fetchHostedAgentConfig(ctx, endpoint, localConfig)
			if err != nil {
				log.Printf("[agents/hosted] refresh.error url=%s err=%v", endpoint, err)
				return
			}
			effective := pool.UpdateConfig(merged)
			prober.UpdateConfig(ctx, &effective)
			log.Printf("[agents/hosted] refresh.ok url=%s agents=%d", endpoint, len(effective.Agents))
		}
		refresh()
		ticker := time.NewTicker(hostedAgentsRefreshInterval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				refresh()
			}
		}
	}()
}

func hostedAgentsURL(relayBaseURL string) (string, error) {
	base := strings.TrimSpace(relayBaseURL)
	if base == "" {
		return "", fmt.Errorf("relay base url required")
	}
	u, err := url.Parse(base)
	if err != nil {
		return "", err
	}
	if u.Scheme == "" || u.Host == "" {
		return "", fmt.Errorf("relay base url must be absolute")
	}
	u.Path = strings.TrimRight(u.Path, "/") + "/api/agents"
	u.RawQuery = ""
	u.Fragment = ""
	return u.String(), nil
}

func fetchHostedAgentConfig(ctx context.Context, endpoint string, localConfig agent.Config) (agent.Config, error) {
	reqCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, endpoint, nil)
	if err != nil {
		return agent.Config{}, err
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return agent.Config{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return agent.Config{}, fmt.Errorf("unexpected status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if err != nil {
		return agent.Config{}, err
	}
	hosted, err := agent.DecodeConfig(body)
	if err != nil {
		return agent.Config{}, err
	}
	return agent.MergeHostedConfig(hosted, localConfig), nil
}

func autoAddExternalProjectRoots(registry *fs.Registry, prefs *preferences.Store) {
	if registry == nil {
		return
	}
	existing := make(map[string]struct{})
	for _, root := range registry.List() {
		normalized := agent.NormalizeComparablePath(root.RootPath)
		if normalized != "" {
			existing[normalized] = struct{}{}
		}
	}
	added := 0
	for _, projectPath := range agent.DiscoverExternalProjectPaths() {
		normalized := agent.NormalizeComparablePath(projectPath)
		if normalized == "" {
			continue
		}
		if _, ok := existing[normalized]; ok {
			continue
		}
		if hasMindFSMetadataDir(projectPath) {
			continue
		}
		if agent.IsTemporaryWorkDir(projectPath) {
			continue
		}
		gitCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		isWorktree, err := gitview.IsInsideWorktree(gitCtx, projectPath)
		cancel()
		if err == nil && isWorktree {
			continue
		}
		location := fs.MetaLocationProject
		if prefs != nil {
			location = prefs.NewProjectMetaLocation()
		}
		pending, err := fs.NewRootInfoForPath(registry.List(), projectPath)
		if err != nil {
			log.Printf("[startup/projects] auto add skipped path=%s err=%v", projectPath, err)
			continue
		}
		pending.MetaLocation = location
		if _, err := pending.EnsureMetaDir(); err != nil {
			log.Printf("[startup/projects] auto add metadata skipped path=%s err=%v", projectPath, err)
			continue
		}
		if _, err := registry.UpsertWithMetaLocation(projectPath, location); err != nil {
			log.Printf("[startup/projects] auto add skipped path=%s err=%v", projectPath, err)
			continue
		}
		existing[normalized] = struct{}{}
		added++
	}
	if added > 0 {
		log.Printf("[startup/projects] auto added external project roots count=%d", added)
	}
}

func hasMindFSMetadataDir(projectPath string) bool {
	projectPath = strings.TrimSpace(projectPath)
	if projectPath == "" {
		return false
	}
	info, err := os.Stat(filepath.Join(projectPath, ".mindfs"))
	return err == nil && info.IsDir()
}

func startExternalProjectDiscoveryLoop(ctx context.Context, registry *fs.Registry, prefs *preferences.Store) {
	if registry == nil {
		return
	}
	ticker := time.NewTicker(externalProjectDiscoveryInterval)
	go func() {
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				autoAddExternalProjectRoots(registry, prefs)
			}
		}
	}()
}

func resolveStaticDir() string {
	if hinted := strings.TrimSpace(os.Getenv(staticDirEnvKey)); hinted != "" {
		if info, err := os.Stat(hinted); err == nil && info.IsDir() {
			return hinted
		}
	}

	if exe, err := os.Executable(); err == nil {
		return resolveStaticDirFromExecutable(exe)
	}
	return ""
}

func resolveStaticDirFromExecutable(exe string) string {
	exe = strings.TrimSpace(exe)
	if exe == "" {
		return ""
	}
	exeDir := filepath.Dir(exe)
	// 本地构建布局为仓库根目录 mindfs + web/dist。
	candidate := filepath.Join(exeDir, "web", "dist")
	if isFrontendStaticDir(candidate) {
		return candidate
	}
	// 发布 zip 解压后，web 目录和可执行文件在同一层级。
	candidate = filepath.Join(exeDir, "web")
	if isFrontendStaticDir(candidate) {
		return candidate
	}
	// 安装布局为 <prefix>/bin/mindfs + <prefix>/share/mindfs/web。
	candidate = filepath.Join(filepath.Dir(exeDir), "share", "mindfs", "web")
	if isFrontendStaticDir(candidate) {
		return candidate
	}
	return ""
}

func isFrontendStaticDir(path string) bool {
	if strings.TrimSpace(path) == "" {
		return false
	}
	for _, name := range []string{"index.html", "favicon.svg"} {
		info, err := os.Stat(filepath.Join(path, name))
		if err != nil || info.IsDir() {
			return false
		}
	}
	return true
}

func RemoveManagedDirFromRegistry(path string) error {
	registry, err := fs.NewDefaultRegistry()
	if err != nil {
		return err
	}
	if err := registry.Load(); err != nil {
		return err
	}
	_, err = registry.Remove(path)
	return err
}

// EnsureTLSCert resolves TLS certificate and key file paths for the server.
// When certFlag or keyFlag are empty, a self-signed certificate is generated
// under os.UserConfigDir/mindfs/ and reused across restarts.
func EnsureTLSCert(certFlag, keyFlag string) (string, string, error) {
	return tlsutil.EnsureCert(certFlag, keyFlag)
}
