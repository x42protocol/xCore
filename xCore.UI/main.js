"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (_) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
exports.__esModule = true;
var electron_1 = require("electron");
var path = require("path");
var url = require("url");
var os = require("os");
var pjson = require('./package.json');
var log = require('electron-log');
var autoUpdater = require('electron-updater').autoUpdater;
var fs = require('fs');
var readChunk = require('read-chunk');
// Set the log level to info. This is only for logging in this Electron main process.
log.transports.file.level = 'info';
var gotTheLock = electron_1.app.requestSingleInstanceLock();
if (!gotTheLock) {
    writeLog('Another instance of node is running. Quitting this instance.');
    electron_1.app.quit();
}
else {
    electron_1.app.on('second-instance', function (event, commandLine, workingDirectory) {
        writeLog('Another instance of node is running. Attempting to show the UI.');
        // Someone tried to run a second instance, we should focus our window.
        if (mainWindow) {
            // If not visible, ensure we show it.
            if (!mainWindow.isVisible()) {
                mainWindow.show();
            }
            // If minimized, ensure we restore it.
            if (mainWindow.isMinimized()) {
                mainWindow.restore();
            }
            // Eventually put focus on the window.
            mainWindow.focus();
        }
    });
}
if (os.arch() === 'arm') {
    writeLog('ARM: Disabling hardware acceleration.');
    electron_1.app.disableHardwareAcceleration();
}
var DaemonState;
(function (DaemonState) {
    DaemonState[DaemonState["Unknown"] = 0] = "Unknown";
    DaemonState[DaemonState["Starting"] = 1] = "Starting";
    DaemonState[DaemonState["Started"] = 2] = "Started";
    DaemonState[DaemonState["Changing"] = 3] = "Changing";
    DaemonState[DaemonState["Stopping"] = 4] = "Stopping";
    DaemonState[DaemonState["Stopped"] = 5] = "Stopped";
    DaemonState[DaemonState["Failed"] = 6] = "Failed";
})(DaemonState || (DaemonState = {}));
// We don't want to support auto download.
autoUpdater.autoDownload = false;
// Keep a global reference of the window object, if you don't, the window will
// be closed automatically when the JavaScript object is garbage collected.
var mainWindow = null;
var daemonState;
var contents = null;
var currentNetwork;
var settings;
var hasDaemon = false;
var args = process.argv.slice(1);
var serve = args.some(function (val) { return val === '--serve'; });
var coin = { identity: 'x42', tooltip: 'xCore' };
require('electron-context-menu')({
    showInspectElement: serve
});
process.on('uncaughtException', function (error) {
    writeLog('Uncaught exception happened:');
    writeLog('Error: ' + error);
});
electron_1.ipcMain.on('start-daemon', function (event, arg) {
    if (daemonState === DaemonState.Started) {
        writeLog('Main process was instructed to start daemon, but is is already running. Ignoring request.');
        event.returnValue = 'OK';
        return;
    }
    if (pjson.upgradedbonversion) {
        arg.upgradedbonversion = pjson.version;
    }
    daemonState = DaemonState.Starting;
    // The "chain" object is supplied over the IPC channel and we should consider
    // it potentially "hostile", if anyone can inject anything in the app and perform
    // a call to the node backend here. Since we are launching a process here,
    // we should make sure to wash and validate the object properly to make it
    // harder to perform a remote execution exploit through this interface.
    assert(isNumber(arg.port));
    assert(isNumber(arg.rpcPort));
    assert(isNumber(arg.apiPort));
    assert(isNumber(arg.wsPort));
    assert(arg.network.length < 20);
    currentNetwork = arg;
    writeLog(currentNetwork);
    if (arg.mode === 'manual') {
        daemonState = DaemonState.Started;
        var msg = 'xCore was started in development mode. This requires the user to be running the daemon manually.';
        writeLog(msg);
        event.returnValue = msg;
    }
    else {
        startDaemon(currentNetwork);
        event.returnValue = 'OK';
    }
});
electron_1.ipcMain.on('settings', function (event, arg) {
    // Update the global settings for the Main thread.
    settings = arg;
    electron_1.app.setLoginItemSettings({
        openAtLogin: arg.openAtLogin
    });
});
electron_1.ipcMain.on('check-for-update', function (event, arg) {
    autoUpdater.checkForUpdates();
});
electron_1.ipcMain.on('download-update', function (event, arg) {
    autoUpdater.downloadUpdate();
});
electron_1.ipcMain.on('install-update', function (event, arg) {
    autoUpdater.quitAndInstall();
});
electron_1.ipcMain.on('daemon-started', function (event, arg) {
    daemonState = DaemonState.Started;
});
electron_1.ipcMain.on('daemon-change', function (event, arg) {
    daemonState = DaemonState.Changing;
});
// Called when the app needs to reset the blockchain database. It will delete the "blocks", "chain" and "coinview", etc folders.
electron_1.ipcMain.on('reset-database', function (event, arg) {
    writeLog('reset-database: User wants to reset database, first attempting to shutdown the node.');
    // Make sure the daemon is shut down first:
    shutdownDaemon(function (success, error) {
        var userDataPath = electron_1.app.getPath('userData');
        var appDataFolder = path.dirname(userDataPath);
        var dataFolder = path.join(appDataFolder, 'x42', arg);
        var folderBlocks = path.join(dataFolder, 'blocks');
        var folderChain = path.join(dataFolder, 'chain');
        var folderCoinView = path.join(dataFolder, 'coinview');
        var folderCommon = path.join(dataFolder, 'common');
        var folderProvenHeaders = path.join(dataFolder, 'provenheaders');
        var folderFinalizedBlock = path.join(dataFolder, 'finalizedBlock');
        var txdb = path.join(dataFolder, 'txdb');
        // After shutdown completes, we'll delete the database.
        deleteFolderRecursive(folderBlocks);
        deleteFolderRecursive(folderChain);
        deleteFolderRecursive(folderCoinView);
        deleteFolderRecursive(folderCommon);
        deleteFolderRecursive(folderProvenHeaders);
        deleteFolderRecursive(folderFinalizedBlock);
        deleteFolderRecursive(txdb);
    });
    event.returnValue = 'OK';
});
electron_1.ipcMain.on('open-data-folder', function (event, arg) {
    var userDataPath = electron_1.app.getPath('userData');
    var appDataFolder = path.dirname(userDataPath);
    var dataFolder = path.join(appDataFolder, 'x42', arg);
    electron_1.shell.openPath(dataFolder);
    event.returnValue = 'OK';
});
electron_1.ipcMain.handle('save-wallet-as', function (event, folder, name) { return __awaiter(void 0, void 0, void 0, function () {
    var filename, source, original, _a, target, destination, _b, error_1, temporary, staged, error_2;
    return __generator(this, function (_c) {
        switch (_c.label) {
            case 0:
                if (!mainWindow || event.sender !== mainWindow.webContents || !name ||
                    path.basename(name) !== name || !path.isAbsolute(folder)) {
                    return [2 /*return*/, false];
                }
                filename = name + '.wallet.json';
                return [4 /*yield*/, electron_1.dialog.showOpenDialog(mainWindow, {
                        title: 'Select the wallet to back up', defaultPath: path.join(folder, filename),
                        properties: ['openFile'], filters: [{ name: 'Wallet file', extensions: ['json'] }]
                    })];
            case 1:
                source = _c.sent();
                if (source.canceled || !source.filePaths.length) {
                    return [2 /*return*/, false];
                }
                original = source.filePaths[0];
                _a = path.basename(original) !== filename;
                if (_a) return [3 /*break*/, 3];
                return [4 /*yield*/, fs.promises.lstat(original)];
            case 2:
                _a = !(_c.sent()).isFile();
                _c.label = 3;
            case 3:
                if (_a) {
                    throw new Error('Select the current wallet file.');
                }
                return [4 /*yield*/, electron_1.dialog.showSaveDialog(mainWindow, {
                        title: 'Save wallet backup as', defaultPath: path.join(electron_1.app.getPath('documents'), filename)
                    })];
            case 4:
                target = _c.sent();
                if (target.canceled || !target.filePath) {
                    return [2 /*return*/, false];
                }
                destination = target.filePath;
                return [4 /*yield*/, fs.promises.realpath(path.dirname(original))];
            case 5:
                _b = (_c.sent());
                return [4 /*yield*/, fs.promises.realpath(path.dirname(destination))];
            case 6:
                if (!(_b === (_c.sent()))) return [3 /*break*/, 10];
                _c.label = 7;
            case 7:
                _c.trys.push([7, 9, , 10]);
                return [4 /*yield*/, fs.promises.lstat(destination)];
            case 8:
                _c.sent();
                throw new Error('Choose a new backup filename in the wallet directory.');
            case 9:
                error_1 = _c.sent();
                if (error_1.code !== 'ENOENT') {
                    throw error_1;
                }
                return [3 /*break*/, 10];
            case 10: return [4 /*yield*/, fs.promises.mkdtemp(path.join(path.dirname(destination), '.xcore-backup-'))];
            case 11:
                temporary = _c.sent();
                staged = path.join(temporary, 'wallet');
                _c.label = 12;
            case 12:
                _c.trys.push([12, , 16, 21]);
                return [4 /*yield*/, fs.promises.copyFile(original, staged)];
            case 13:
                _c.sent();
                return [4 /*yield*/, fs.promises.chmod(staged, 384)];
            case 14:
                _c.sent();
                return [4 /*yield*/, fs.promises.rename(staged, destination)];
            case 15:
                _c.sent();
                return [2 /*return*/, true];
            case 16:
                _c.trys.push([16, 18, , 19]);
                return [4 /*yield*/, fs.promises.unlink(staged)];
            case 17:
                _c.sent();
                return [3 /*break*/, 19];
            case 18:
                error_2 = _c.sent();
                if (error_2.code !== 'ENOENT') {
                    throw error_2;
                }
                return [3 /*break*/, 19];
            case 19: return [4 /*yield*/, fs.promises.rmdir(temporary)];
            case 20:
                _c.sent();
                return [7 /*endfinally*/];
            case 21: return [2 /*return*/];
        }
    });
}); });
electron_1.ipcMain.on('open-dev-tools', function (event, arg) {
    mainWindow.webContents.openDevTools();
    event.returnValue = 'OK';
});
electron_1.ipcMain.on('get-wallet-seed', function (event, arg) {
    writeLog('get-wallet-seed: Send the encrypted seed and chain code to the UI.');
    // TODO: Consider doing this async to avoid UI hanging, but to simplify the integration at the moment and
    // use return value, we rely on sync read.  "readChunk(filePath, startPosition, length)" <- async
    // Read 300 characters, that should be more than enough to get the encryptedSeed. Consider doing a loop until we find it.
    var dataBuffer = readChunk.sync(arg, 1, 500);
    var data = dataBuffer.toString('utf8');
    var key = '"encryptedSeed":"';
    var startIndex = data.indexOf(key);
    var endIndex = data.indexOf('",', startIndex);
    var seed = data.substring(startIndex + key.length, endIndex);
    var keyChainCode = '"chainCode":"';
    var startIndexChainCode = data.indexOf(keyChainCode);
    var endIndexChainCode = data.indexOf('",', startIndexChainCode);
    var chainCode = data.substring(startIndexChainCode + keyChainCode.length, endIndexChainCode);
    // chainCodeDecoded: Buffer.from(chainCode, 'base64')
    event.returnValue = { encryptedSeed: seed, chainCode: chainCode };
});
autoUpdater.on('checking-for-update', function () {
    if (!serve) {
        contents.send('checking-for-update');
        writeLog('Checking for update...');
    }
});
autoUpdater.on('error', function (error) {
    contents.send('update-error', error);
});
autoUpdater.on('update-available', function (info) {
    contents.send('update-available', info);
});
autoUpdater.on('update-not-available', function (info) {
    contents.send('update-not-available', info);
});
autoUpdater.on('update-downloaded', function (info) {
    contents.send('update-downloaded', info);
});
autoUpdater.on('download-progress', function (progressObj) {
    contents.send('download-progress', progressObj);
    var log_message = 'Download speed: ' + progressObj.bytesPerSecond;
    log_message = log_message + ' - Downloaded ' + progressObj.percent + '%';
    log_message = log_message + ' (' + progressObj.transferred + '/' + progressObj.total + ')';
    writeLog(log_message);
});
function deleteFolderRecursive(folder) {
    if (fs.existsSync(folder)) {
        fs.readdirSync(folder).forEach(function (file, index) {
            var curPath = folder + '/' + file;
            if (fs.lstatSync(curPath).isDirectory()) { // recurse
                deleteFolderRecursive(curPath);
            }
            else { // delete file
                fs.unlinkSync(curPath);
            }
        });
        fs.rmdirSync(folder);
    }
}
function createWindow() {
    // Create the browser window.
    mainWindow = new electron_1.BrowserWindow({
        width: 1150,
        height: 800,
        frame: true,
        minWidth: 1080,
        minHeight: 400,
        title: 'xCore',
        webPreferences: { webSecurity: false, nodeIntegration: true, enableRemoteModule: true }
    });
    contents = mainWindow.webContents;
    mainWindow.setMenu(null);
    // Make sure links that open new window, e.g. target="_blank" launches in external window (browser).
    mainWindow.webContents.on('new-window', function (event, linkUrl) {
        event.preventDefault();
        electron_1.shell.openExternal(linkUrl);
    });
    if (serve) {
        mainWindow.webContents.openDevTools();
        require('electron-reload')(__dirname, {
            electron: require(__dirname + "/node_modules/electron")
        });
        writeLog('Creating Window and loading: http://localhost:4200?coin=' + coin.identity);
        mainWindow.loadURL('http://localhost:4200?coin=' + coin.identity);
    }
    else {
        writeLog('Creating Window and loading: ' + path.join(__dirname, 'dist/index.html'));
        mainWindow.loadURL(url.format({
            pathname: path.join(__dirname, 'dist/index.html'),
            protocol: 'file:',
            slashes: true
        }));
    }
    // Emitted when the window is going to close.
    mainWindow.on('close', function (event) {
        writeLog("close event on mainWindow was triggered. Calling shutdown method. Daemon state is: " + daemonState + ".");
        // If daemon stopping has not been triggered, it means it likely never started and user clicked Exit on the error dialog. Exit immediately.
        // Additionally if it was never started, it is already stopped.
        if (daemonState === DaemonState.Stopping || daemonState === DaemonState.Stopped) {
            writeLog('Daemon was in stopping mode, so exiting immediately without showing status any longer.');
            return true;
        }
        else {
            // If shutdown not initated yet, perform it.
            if (daemonState === DaemonState.Started) {
                writeLog('Daemon shutdown initiated... preventing window close, and informing UI that shutdown is in progress.');
                daemonState = DaemonState.Stopping;
                event.preventDefault();
                contents.send('daemon-exiting');
                // Call the shutdown while we show progress window.
                shutdown(function () { });
                return true;
            }
            else { // Else, allow window to be closed. This allows users to click X twice to immediately close the window.
                writeLog('ELSE in the CLOSE event. Should only happen on double-click on exit button.');
            }
        }
    });
    mainWindow.on('minimize', function (event) {
        if (!settings.showInTaskbar) {
            event.preventDefault();
            mainWindow.hide();
        }
    });
    // Emitted when the window is closed.
    mainWindow.on('closed', function () {
        // Dereference the window object, usually you would store window
        // in an array if your app supports multi windows, this is the time
        // when you should delete the corresponding element.
        mainWindow = null;
    });
}
// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
electron_1.app.on('ready', function () {
    createTray();
    createWindow();
});
electron_1.app.on('before-quit', function () {
    writeLog('xCore was exited.');
});
var shutdown = function (callback) {
    writeLog('Signal a shutdown to the daemon.');
    shutdownDaemon(function (success, error) {
        if (success) {
            writeLog('Shutdown daemon signaling completed. Waiting for exit signal.');
            callback();
        }
        else {
            writeError('Shutdown daemon signaling failed. Attempting a single retry.');
            writeError(error);
            // Perform another retry, and quit no matter the result.
            shutdownDaemon(function (ok, err) {
                if (ok) {
                    writeLog('Shutdown daemon retry signaling completed successfully.');
                }
                else {
                    writeError('Shutdown daemon retry signaling failed.');
                    writeError(err);
                }
                // Inform that we are unable to shutdown the daemon.
                contents.send('daemon-exited', { message: 'Unable to communicate with background process.' });
                callback();
            });
        }
    });
};
var quit = function () {
    electron_1.app.quit();
};
electron_1.app.on('window-all-closed', function () {
    quit();
});
electron_1.app.on('activate', function () {
    // On OS X it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (mainWindow === null) {
        createWindow();
    }
});
function startDaemon(chain) {
    hasDaemon = true;
    var folderPath = chain.path || getDaemonPath();
    var daemonName;
    if (chain.name === 'x42') {
        daemonName = 'Blockcore.Node';
    }
    // If path is not specified and Win32, we'll append .exe
    if (!chain.path && os.platform() === 'win32') {
        daemonName += '.exe';
    }
    else if (chain.path) {
        daemonName += '.dll';
    }
    var daemonPath = path.resolve(folderPath, daemonName);
    writeLog('start-daemon: ' + daemonPath);
    launchDaemon(daemonPath, chain);
}
function getDaemonPath() {
    var apiPath;
    if (os.platform() === 'win32') {
        apiPath = path.resolve(__dirname, '..\\..\\resources\\daemon\\');
    }
    else if (os.platform() === 'linux') {
        apiPath = path.resolve(__dirname, '..//..//resources//daemon//');
    }
    else {
        apiPath = path.resolve(__dirname, '..//..//resources//daemon//');
    }
    return apiPath;
}
function launchDaemon(apiPath, chain) {
    var daemonProcess;
    // TODO: Consider a future improvement that would ensure we don't loose a reference to an existing spawned process.
    // If launch is called twice, it might spawn two processes and loose the reference to the first one, and the new process will die due to TCP port lock.
    var spawnDaemon = require('child_process').spawn;
    var commandLineArguments = [];
    commandLineArguments.push('--chain=X42');
    commandLineArguments.push('--upgradedbonversion=' + chain.upgradedbonversion);
    if (os.platform() === 'win32' || os.platform() === 'linux') {
        commandLineArguments.push('-dbtype=leveldb');
    }
    if (chain.mode === 'local') {
        if (!apiPath || apiPath.length < 3 || !chain.datafolder || chain.datafolder.length < 3) {
            contents.send('daemon-error', "CRITICAL: Cannot launch daemon, missing either daemon path or data folder path.");
            daemonState = DaemonState.Failed;
            return;
        }
        // Only append the apiPath as argument if we are in local mode.
        commandLineArguments.push(apiPath);
    }
    commandLineArguments.push('-port=' + chain.port);
    commandLineArguments.push('-rpcport=' + chain.rpcPort);
    commandLineArguments.push('-apiport=' + chain.apiPort);
    commandLineArguments.push('-wsport=' + chain.wsPort);
    commandLineArguments.push('-enableWS=' + "true");
    if (chain.datafolder) {
        commandLineArguments.push('-datadir=' + chain.datafolder);
    }
    if (chain.mode === 'light') {
        commandLineArguments.push('-light');
    }
    if (chain.network.indexOf('regtest') > -1) {
        commandLineArguments.push('-regtest');
    }
    else if (chain.network.indexOf('test') > -1) {
        commandLineArguments.push('-testnet');
    }
    writeLog('LAUNCH: ' + apiPath);
    writeLog('ARGS: ' + JSON.stringify(commandLineArguments));
    // TODO: Consider adding an advanced option in the setup dialog, to allow a custom datadir folder.
    // if (chain.dataDir != null)
    // commandLineArguments.push("-datadir=" + chain.dataDir);
    writeLog('Starting daemon with parameters: ' + commandLineArguments);
    if (chain.mode === 'local') {
        daemonProcess = spawnDaemon('dotnet', commandLineArguments, {
            detached: true
        });
    }
    else {
        daemonProcess = spawnDaemon(apiPath, commandLineArguments, {
            detached: true
        });
    }
    daemonProcess.stdout.on('data', function (data) {
        writeDebug("x42: " + data);
    });
    /** Exit is triggered when the process exits. */
    daemonProcess.on('exit', function (code, signal) {
        writeLog("x42 Node process exited with code " + code + " and signal " + signal + " when the state was " + daemonState + ".");
        // There are many reasons why the daemon process can exit, we'll show details
        // in those cases we get an unexpected shutdown code and signal.
        if (daemonState === DaemonState.Changing) {
            writeLog('Daemon exit was expected, the user is changing the network mode.');
        }
        else if (daemonState === DaemonState.Starting) {
            contents.send('daemon-error', "CRITICAL: x42 Node process exited during startup with code " + code + " and signal " + signal + ".");
        }
        else if (daemonState === DaemonState.Started) {
            contents.send('daemon-error', "x42 Node process exited manually or crashed, with code " + code + " and signal " + signal + ".");
        }
        else {
            // This is a normal shutdown scenario, but we'll show error dialog if the exit code was not 0 (OK).   
            if (code !== 0) {
                contents.send('daemon-error', "x42 Node shutdown completed, but resulted in exit code " + code + " and signal " + signal + ".");
            }
            else {
                // Check is stopping of daemon has been requested. If so, we'll notify the UI that it has completed the exit.
                contents.send('daemon-exited');
            }
        }
        daemonState = DaemonState.Stopped;
    });
    daemonProcess.on('error', function (code, signal) {
        writeError("x42 Node process failed to start. Code " + code + " and signal " + signal + ".");
    });
}
function shutdownDaemon(callback) {
    if (!hasDaemon) {
        writeLog('xCore is in mobile mode, no daemon to shutdown.');
        callback(true, null);
        contents.send('daemon-exited'); // Make the app shutdown.
        return;
    }
    daemonState = DaemonState.Stopping;
    if (!currentNetwork) {
        writeLog('Network not selected, nothing to shutdown.');
        callback(true, null);
        return;
    }
    if (process.platform !== 'darwin') {
        writeLog('Sending POST request to shut down daemon.');
        var http = require('http');
        var options = {
            hostname: 'localhost',
            port: currentNetwork.apiPort,
            path: '/api/node/shutdown',
            method: 'POST'
        };
        var req = http.request(options);
        req.on('response', function (res) {
            if (res.statusCode === 200) {
                writeLog('Request to shutdown daemon returned HTTP success code.');
                callback(true, null);
            }
            else {
                writeError('Request to shutdown daemon returned HTTP failure code: ' + res.statusCode);
                callback(false, res);
            }
        });
        req.on('error', function (err) {
            writeError('Request to shutdown daemon failed.');
            callback(false, err);
        });
        req.setHeader('content-type', 'application/json-patch+json');
        req.write('true');
        req.end();
    }
}
function createTray() {
    // Put the app in system tray
    var trayIcon;
    if (serve) {
        trayIcon = electron_1.nativeImage.createFromPath('./src/assets/images/icons/32x32.png');
    }
    else {
        trayIcon = electron_1.nativeImage.createFromPath(path.resolve(__dirname, '../../resources/src/assets/images/icons/32x32.png'));
    }
    var systemTray = new electron_1.Tray(trayIcon);
    var contextMenu = electron_1.Menu.buildFromTemplate([
        {
            label: 'Hide/Show',
            click: function () {
                mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
            }
        },
        {
            label: 'Exit',
            click: function () {
                mainWindow.close();
            }
        }
    ]);
    systemTray.setToolTip(coin.tooltip);
    systemTray.setContextMenu(contextMenu);
    systemTray.on('click', function () {
        if (!mainWindow.isVisible()) {
            mainWindow.show();
        }
        if (!mainWindow.isFocused()) {
            mainWindow.focus();
        }
    });
    electron_1.app.on('window-all-closed', function () {
        if (systemTray) {
            systemTray.destroy();
        }
    });
}
function writeDebug(msg) {
    log.debug(msg);
    if (contents) {
        contents.send('log-debug', msg);
    }
}
function writeLog(msg) {
    log.info(msg);
    if (contents) {
        contents.send('log-info', msg);
    }
}
function writeError(msg) {
    log.error(msg);
    if (contents) {
        contents.send('log-error', msg);
    }
}
function isNumber(value) {
    return !isNaN(Number(value.toString()));
}
function assert(result) {
    if (result !== true) {
        throw new Error('The network configuration is invalid. Unable to continue.');
    }
}
