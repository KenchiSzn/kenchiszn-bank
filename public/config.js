
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import firebaseConfig from "./firebaseConfig.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  getAdditionalUserInfo,
  sendPasswordResetEmail,
  signOut
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import { getDatabase, ref, set, onValue, get } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-database.js";

export default class FirebaseBank {
  current_user = null

  constructor() {
    this.app = initializeApp(firebaseConfig);
    this.auth = getAuth(this.app);
    this.provider = new GoogleAuthProvider();
    this.database = getDatabase(this.app);
  }


  registerWithEmailAndPassword(fullname, email, password) {
    if (fullname == "" || email == "" || password == "") {
      return {
        status: false,
        message: "All Inputs Fields Required"
      }
    }

    return createUserWithEmailAndPassword(this.auth, email, password)
      .then(async(userCredential) => {
        const user = userCredential.user;
        console.log(user);

        //save user to db
        await this.saveUsertoDB(user, fullname)

        return {
          status: true,
          message: "Account created successfully",
          data: user
        }
      })
      .catch((error) => {
        const errorCode = error.code;
        const errorMessage = error.message;
        console.log(errorMessage);

        return {
          status: false,
          message: errorMessage
        }

      });
  }


  registerWithGoogle() {
    return signInWithPopup(this.auth, this.provider)
      .then((result) => {
        const user = result.user;
        // await this.saveUsertoDB(user, user.displayName)
        return {
          status: true,
          message: "Account created successfully",
          data: user
        }
      })
      .catch((error) => {
        const errorMessage = error.message;
        console.log(errorMessage);

        return {
          status: false,
          message: errorMessage
        }
      })
  }

  loginWithEmailAndPassword(email, password) {
    if (email == "" || password == "") {
      return {
        status: false,
        message: "All Inputs Fields Required"
      }
    }

    return signInWithEmailAndPassword(this.auth, email, password)
      .then((userCredential) => {
        //Signed in
        const user = userCredential.user;
        return {
          status: true,
          message: "Login Successful",
          data: user
        }
      })
      .catch((error) => {
        const errorCode = error.code;
        const errorMessage = error.message;

        return {
          status: false,
          message: errorMessage
        }

      });

  }

  resetPassword(email) {
    return sendPasswordResetEmail(this.auth, email)
      .then(() => {
        return {
          status: true,
          message: "Password reset link sent"
        }
      })
      .catch((error) => {
        const errorCode = error.code;
        const errorMessage = error.message;
      });
  }

  checkUserAuth() {
      return new Promise((resolve)=>{
         const unsubscribe = onAuthStateChanged(this.auth, (user)=>{
            unsubscribe()
                if(user){
                    
                    this.getUserById(user.uid)
                    .then((res)=>{
                        resolve({status: true, data: res}) 
                    })
                }
                else{
                    resolve({status: false})
                }
            })
        })
  }

  setPin(pin) {
    if (!pin || pin.toString().length !== 4) {
      return {
        status: false,
        message: "Invalid pin"
      }
    }

    this.current_user.pin = pin
    console.log(this.current_user);

    let userRef = ref(this.database, "users/" + this.current_user.userId)
    set(userRef, this.current_user)

    return {
      status: true,
      message: "Pin set successfully",
      data: this.current_user
    }
  }

  logout() {
    signOut(this.auth)
      .then(() => {
        window.location.href = "./index.html"
      }).catch((error) => {
        console.log("An error occured");

      });
  }

  saveUsertoDB(user, fullname) {

    let userId = user.uid
    let imageUrl = user.photoUrl ?? null
    let email = user.email
    let balance = 0.0
    let rand = Math.round(Math.random() * 100000000)
    let account_no = "20" + rand
    let pin = null


    const userRef = ref(this.database, 'users/' + userId)
    return set(userRef, {
      userId,
      fullname,
      email,
      imageUrl: imageUrl,
      balance,
      account_no,
      pin: pin
    })
  }


getUserById(uid){
        const userRef = ref(this.database, "users/" + uid)
        let res = new Promise((resolve)=>{
            onValue(userRef, (snapshot) => {
                const data = snapshot.val();

                // set current user 
                this.current_user = data

                resolve(data)
            });            
        })

        return res
    }

  getUserByAccount(recipient_acct) {
    let recipient = new Promise((resolve) => {
      const userRef = ref(this.database, "users/")
      onValue(userRef, (snapshot) => {
        const data = snapshot.val()
        let allusers = Object.values(data)
        let res = allusers.find(user => user.account_no == recipient_acct)
        resolve(res)
      })
    })
    return recipient
  }
  performDeposit(amount, pin) {
    if (amount < 1) {
      return {
        status: false,
        message: "Invalid amount"
      }
    }

    if (pin !== this.current_user.pin) {
      return {
        status: false,
        message: "Incorrect pin"
      }
    }

    let current_balance = parseFloat(this.current_user.balance)

    current_balance += parseFloat(amount)
    this.current_user.balance = current_balance
    
    let userRef = ref(this.database, "users/" + this.current_user.userId)
    set(userRef, this.current_user)

    console.log(this.current_user, 'qwerty');

    this.logTransaction("Deposit", amount, this.current_user.userId, null, this.current_user.account_no, null)

    return {
      status: true,
      message: "Deposit successful",
      data: this.current_user
    }
  }


  performWithdrawal(amount, pin) {

    if (amount < 1) {
      return {
        status: false,
        message: "Invalid amount"
      }
    }
    if (pin !== this.current_user.pin) {
      return {
        status: false,
        message: "Incorrect pin"
      }
    }

    else if (amount > this.current_user.balance) {
      return {
        status: false,
        message: "Insufficient fund"
      }
    }

    let current_balance = parseFloat(this.current_user.balance)

    current_balance -= parseFloat(amount)
    this.current_user.balance = current_balance
    // console.log(this.current_user);

    
    let userRef = ref(this.database, "users/" + this.current_user.userId)
    set(userRef, this.current_user)

    this.logTransaction("Withdrawal", amount, this.current_user.userId, this.current_user.account_no, null)

    return {
      status: true,
      message: "Withdrawal successful",
      data: this.current_user
    }
  }


  performTransfer(recipient, amount, pin) {
    if (amount == null || amount < 1) {
      return {
        status: false,
        message: "Insufficient funds"
      }
    }

    if (pin != this.current_user.pin) {
      return {
        status: false,
        message: "Incorrect pin"
      }
    }

    if (amount > this.current_user.balance) {
      return {
        status: false,
        message: "Insufficient funds"
      }
    }

    if (recipient.account_no === this.current_user.account_no) {
      return {
        status: false,
        message: "Can't transfer to self"
      }
    }

    let recipient_balance = parseFloat(recipient.balance)
    recipient_balance += parseFloat(amount)

    recipient.balance = recipient_balance
    this.current_user.balance -= parseFloat(amount)

    
    let userRef = ref(this.database, "users/" + this.current_user.userId)
    set(userRef, this.current_user)
    
    let recipient_ref = ref(this.database, "users/" + recipient.userId)
    set(recipient_ref, recipient)

    this.logTransaction("Transfer out", amount, this.current_user.userId, this.current_user.account_no, recipient.account_no)
    this.logTransaction("Transfer In", amount, recipient.userId, this.current_user.account_no, recipient.account_no)


    return {
      status: true,
      message: "Transaction successful",
      data: this.current_user
    }

  }

  logTransaction(type, amount, userId, senderAccount, receiverAccount) {
    let trxId = Date.now().toString()
    let trxData = {
        id: trxId,
        amount: parseFloat(amount),
        type: type,
        sender: senderAccount,
        receiver: receiverAccount,
        date: new Date().toLocaleString()
    }

    // if (!this.current_user.transactions) {
    //     this.current_user.transactions = {}
    // }
    // this.current_user.transactions[trxId] = trxData

    let trxRef = ref(this.database, "users/" + userId + "/transactions/" + trxId)
    set(trxRef, trxData)

    return trxData
}






















}
