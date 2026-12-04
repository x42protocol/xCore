import { Component, OnInit, OnDestroy } from '@angular/core';
import { ApplicationStateService } from '../shared/services/application-state.service';
import { EMPTY, Subscription } from 'rxjs';
import { skip, switchMap, distinctUntilChanged } from 'rxjs/operators';
import { ElectronService } from 'ngx-electron';
import { ApiEvents } from '../shared/services/api.events';
import { SettingsService } from '../shared/services/settings.service';
import { NotificationService } from '../shared/services/notification.service';
import { StakeNotifications } from './stake-notifications';
import { MenuItem } from 'primeng/api';

@Component({
  selector: 'app-wallet-component',
  templateUrl: './wallet.component.html',
  styleUrls: ['./wallet.component.css'],
})
export class WalletComponent implements OnInit, OnDestroy {
  private stakeHistory: Subscription;

  constructor(public appState: ApplicationStateService,
              private settings: SettingsService,
              private events: ApiEvents,
              private notifications: NotificationService,
              private electron: ElectronService) { }
  public contextMenuItems: MenuItem[];

  ngOnInit() {
    this.contextMenuItems = [
      {
        label: 'x42 xCore ' + this.appState.version,
        icon: 'pi goat-icon'
      }
    ];

    if (!this.electron.isElectronApp) { return; }
    let stakes: StakeNotifications;
    this.stakeHistory = this.settings.stakeNotifications$.pipe(
      distinctUntilChanged(),
      switchMap(enabled => {
        if (!enabled) { this.electron.ipcRenderer.send('stake-tray-tooltip', false); }
        stakes = new StakeNotifications(Date.now() / 1000);
        // The cached emission can belong to a previous wallet or a previous session.
        return enabled ? this.events.x42StakingHistory.pipe(skip(1)) : EMPTY;
      })
    ).subscribe(response => {
      if (!response || !Array.isArray(response.data)) { return; }
      const count = stakes.observe(response.data);
      if (!count) { return; }
      const win = this.electron.remote.getCurrentWindow();
      if (win.isMinimized() || !win.isVisible()) {
        this.electron.ipcRenderer.send('stake-tray-tooltip', true);
        this.notifications.show({ title: 'xCore', body: count === 1 ? 'New staking reward received.' :
          count + ' new staking rewards received.' });
      }
    });
  }

  ngOnDestroy() {
    if (this.stakeHistory) {
      this.stakeHistory.unsubscribe();
      this.electron.ipcRenderer.send('stake-tray-tooltip', false);
    }
  }
}
