import { Component, OnInit, Input, Output, EventEmitter, HostListener } from '@angular/core';
import { FormGroup, Validators, FormBuilder } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../shared/services/api.service';
import { PasswordValidationDirective } from '../../shared/directives/password-validation.directive';
import { WalletCreation } from '../../shared/models/wallet-creation';
import { Message } from 'primeng/api';
import { DynamicDialogRef } from 'primeng/dynamicdialog';

@Component({
  selector: 'app-create-component',
  templateUrl: './create.component.html',
  styleUrls: ['./create.component.css'],
})

export class CreateComponent implements OnInit {
  constructor(
    private apiService: ApiService,
    private router: Router,
    private fb: FormBuilder,
    public ref: DynamicDialogRef,
  ) { }

  @Input() name: string;
  @Input() filename: string;
  @Output() isCreated: EventEmitter<boolean> = new EventEmitter<boolean>();

  public createWalletForm: FormGroup;
  public displayMnemonic = false;
  public displayMnemonicConfirm = false;
  public queryParams: object;
  public resultMessage: Message[] = [];
  public walletCreated = false;

  private newWallet: WalletCreation;
  private mnemonic: string;

  formErrors = {
    walletName: '',
    walletPassphrase: '',
    walletPassword: '',
    walletPasswordConfirmation: ''
  };

  validationMessages = {
    walletName: {
      required: 'A wallet name is required.',
      minlength: 'A wallet name must be at least one character long.',
      maxlength: 'A wallet name cannot be more than 24 characters long.',
      pattern: 'Please enter a valid wallet name. [a-Z] and [0-9] are the only characters allowed.'
    },
    walletPassword: {
      required: 'A password is required.',
      pattern: 'A password must be at least 10 characters long and contain one lowercase and uppercase alphabetical character and a number.'
    },
    walletPasswordConfirmation: {
      required: 'Confirm your password.',
      walletPasswordConfirmation: 'Passwords do not match.'
    }
  };

  ngOnInit() {
    this.getNewMnemonic();
    this.buildCreateForm();
  }

  private buildCreateForm(): void {
    this.createWalletForm = this.fb.group({
      walletName: ['',
        Validators.compose([
          Validators.required,
          Validators.minLength(1),
          Validators.maxLength(24),
          Validators.pattern(/^[a-zA-Z0-9]*$/)
        ])
      ],
      walletPassphrase: [''],
      walletPassword: ['',
        Validators.required,
        // Validators.compose([
        // Validators.required,
        // Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.{10,})/)])
      ],
      walletPasswordConfirmation: ['', Validators.required],
      selectNetwork: ['test', Validators.required]
    }, {
      validator: PasswordValidationDirective.MatchPassword
    });

    this.createWalletForm.valueChanges
      .subscribe(data => this.onValueChanged(data));

    this.onValueChanged();
  }

  onValueChanged(data?: any) {
    if (!this.createWalletForm) { return; }
    const form = this.createWalletForm;

    // tslint:disable-next-line:forin
    for (const field in this.formErrors) {
      this.formErrors[field] = '';
      const control = form.get(field);
      if (control && control.dirty && !control.valid) {
        const messages = this.validationMessages[field];

        // tslint:disable-next-line:forin
        for (const key in control.errors) {
          this.formErrors[field] += messages[key] + ' ';
        }
      }
    }
  }

  public onBackClicked() {
    this.router.navigate(['/setup']);
  }

  public onClose() {
    this.ref.close();
  }

  @HostListener('document:keydown.enter', ['$event'])
  public onEnterPressed(event: KeyboardEvent) {
    if (this.displayMnemonic) {
      event.preventDefault();
      this.continueMnemonic();
    } else if (this.walletCreated) {
      event.preventDefault();
      this.onClose();
    }
  }

  public onContinueClicked() {
    if (this.mnemonic && this.createWalletForm.valid) {
      this.newWallet = new WalletCreation(
        this.createWalletForm.get('walletName').value,
        this.mnemonic,
        this.createWalletForm.get('walletPassword').value,
        this.createWalletForm.get('walletPassphrase').value,
      );

      this.queryParams = { name: this.newWallet.name, mnemonic: this.newWallet.mnemonic, password: this.newWallet.password, passphrase: this.newWallet.passphrase };
      this.displayMnemonic = true;
    }
  }

  private getNewMnemonic() {
    this.apiService.getNewMnemonic()
      .subscribe(
        response => {
          this.mnemonic = response;
        }
      );
  }

  continueMnemonic() {
    this.displayMnemonic = false;
    this.displayMnemonicConfirm = true;
  }

  walletCreateResult(walletCreated: boolean): void {
    if (walletCreated) {
      this.resultMessage = [{ severity: 'success', summary: 'Wallet Created', detail: ' Your wallet has been created. Keep your secret words, password and passphrase safe!' }];
      this.walletCreated = true;
      this.isCreated.emit(true);
      this.router.navigate(['']);
    }
    this.displayMnemonicConfirm = false;
  }

  walletExists(): void {
    this.resultMessage = [{ severity: 'info', summary: 'Wallet Exists', detail: '<br>' + this.name + ' wallet exists, please continue to the next step.' }];
    this.isCreated.emit(true);
  }

  goBackToWords(goBack: boolean): void {
    if (goBack) {
      this.displayMnemonic = true;
      this.displayMnemonicConfirm = false;
    }
  }

}
