package main

import (
	"embed"
	"log"
	"os"
	"path/filepath"
	"runtime"

	"github.com/Sanjeever/model-verdict/internal/workbench"
	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	var window *application.WebviewWindow
	app := application.New(application.Options{
		Name:        "Model Verdict",
		Description: "Local model evaluation and inference benchmarking",
		Assets:      application.AssetOptions{Handler: application.AssetFileServerFS(assets)},
		Mac:         application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: true},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "com.sanjeever.model-verdict",
			OnSecondInstanceLaunch: func(_ application.SecondInstanceData) {
				if window != nil {
					window.Restore()
					window.Show()
					window.Focus()
				}
			},
		},
	})
	directory := os.Getenv("MODEL_VERDICT_DATA_DIR")
	if directory == "" {
		config, err := os.UserConfigDir()
		if err != nil {
			log.Fatal(err)
		}
		directory = filepath.Join(config, "Model Verdict")
	}
	workspace, err := workbench.New(filepath.Join(directory, "workspace.db"))
	if err != nil {
		log.Fatal(err)
	}
	app.RegisterService(application.NewService(workspace))
	window = app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name: "main", Title: "Model Verdict",
		Width: 1320, Height: 850, MinWidth: 760, MinHeight: 560,
		Frameless: runtime.GOOS != "darwin",
		Mac: application.MacWindow{
			InvisibleTitleBarHeight: 48,
			TitleBar:                application.MacTitleBarHiddenInset,
		},
		BackgroundColour: application.NewRGB(246, 247, 244),
		URL:              "/",
	})
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
