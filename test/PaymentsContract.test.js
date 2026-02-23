const { loadFixture, time , expect, ethers } = require("./setup");

// describe("PaymentsContract", () => {
//     async function deploy() {
//         const [user1, user2] = await ethers.getSigners();

//         const factory = await ethers.getContractFactory("PaymentContract");
//         const c_payment = await factory.deploy();
//         await c_payment.waitForDeployment();
//         return { c_payment, user1, user2 };
//     }

//     it("empty balance and contract address fromat is correct",async()=>{
//         const { c_payment, user1, user2 } = await loadFixture(deploy);

//         console.log("Contract address: ", await c_payment.getAddress());

//         console.log("User1 address: ", await user1.address);
//         console.log("User2 address: ", await user2.address);

//         console.log("User1 balance: ", await ethers.provider.getBalance(user1.address));
//         console.log("User2 balance: ", await ethers.provider.getBalance(user2.address));

//         expect(c_payment.target, "Contract address isn't correct").to.be.properAddress;

//         // await c_payment.pay("First payment", {value: 3000}); // 3000 wei

//         // console.log("Contract balance: ", await ethers.provider.getBalance(c_payment.target));

//         const balance = await c_payment.get_current_balance();
//         console.log("Contract balance: ", balance);
//         expect(balance, "Contract balance must be: 0 ETH").to.be.eq(0);
//     })

//     it("pay function", async () => {
//         const { c_payment, user1, user2 } = await loadFixture(deploy);

//         const wei = 2000;
//         const payment_message = "Hello from hardhat";

//         await expect(()=> c_payment.pay(payment_message, {value: wei}), `User balance must changed for: ${wei}`).to.changeEtherBalance(user1, -wei);

//         const payment_index = 0;

//         const payment = await c_payment.get_payment(user1.address, payment_index);
//         console.log(payment);
        
//         console.log("Block number: ", await ethers.provider.getBlockNumber());

//         const current_block = await ethers.provider.getBlock(
//             await ethers.provider.getBlockNumber()
//         );

//         expect(payment.value, "Expected value and result are same").to.be.eq(wei);
//         expect(payment.timestamp, "Expected timestamp and result are same").to.be.eq(current_block.timestamp);
//         expect(payment.from, "Expected from and result are same").to.be.eq(await user1.address);
//         expect(payment.message, "Expected message and result are same").to.be.eq(payment_message);

//         const wei_min = 1000;
//         const reverted_message = "Transfered less than minimum";

//         await expect(c_payment.connect(user2).pay(payment_message, {value: wei_min})).to.be.revertedWith(reverted_message);

//         const tx = await c_payment.connect(user2).pay(payment_message, {value: wei});
//         // console.log("Transaction: ", tx);

//         await expect(tx).to.emit(c_payment, "NewPayment").withArgs(user2.address, wei)
//     })
// })


describe("PaymentsContract", function () {
  async function deployFixture() {
    const [grandma, kid1, kid2, stranger] = await ethers.getSigners();
    const depositAmount = ethers.parseEther("10"); 

    const GrandmaGift = await ethers.getContractFactory("GrandmaGift");
    const contract = await GrandmaGift.deploy({ value: depositAmount });

    const latestTime = await time.latest();
    const tomorrow = latestTime + (24 * 60 * 60);
    const dayAfterTomorrow = latestTime + (2 * 24 * 60 * 60);

    return { contract, grandma, kid1, kid2, stranger, depositAmount, tomorrow, dayAfterTomorrow };
  }

  it("Бабуся може задеплоїти, внести кошти і задати онуків", async function () {
    const { contract, grandma, kid1, kid2, tomorrow, dayAfterTomorrow } = await loadFixture(deployFixture);
    
    await expect(contract.connect(grandma).setGrandchildren(
        [kid1.address, kid2.address], 
        [tomorrow, dayAfterTomorrow]
    )).to.be.fulfilled;
    
    expect(await contract.grandma()).to.equal(grandma.address);
  });

  it("Сума правильно ділиться між онуками", async function () {
    const { contract, grandma, kid1, kid2, tomorrow, dayAfterTomorrow, depositAmount } = await loadFixture(deployFixture);
    
    await contract.connect(grandma).setGrandchildren([kid1.address, kid2.address], [tomorrow, dayAfterTomorrow]);
    
    const expectedShare = depositAmount / 2n;
    expect(await contract.amountPerGrandchild()).to.equal(expectedShare);
  });

  it("Спроба зняти до дня народження -> транзакцію відхилено", async function () {
    const { contract, grandma, kid1, tomorrow } = await loadFixture(deployFixture);
    await contract.connect(grandma).setGrandchildren([kid1.address], [tomorrow]);

    await expect(contract.connect(kid1).withdraw()).to.be.revertedWith("Too early! Wait for your birthday");
  });

  it("Успішне зняття у день народження", async function () {
    const { contract, grandma, kid1, tomorrow, depositAmount } = await loadFixture(deployFixture);
    await contract.connect(grandma).setGrandchildren([kid1.address], [tomorrow]);

    await time.increaseTo(tomorrow);

    await expect(contract.connect(kid1).withdraw()).to.changeEtherBalance(kid1, depositAmount);
  });

  it("Успішне зняття після дня народження", async function () {
    const { contract, grandma, kid1, tomorrow } = await loadFixture(deployFixture);
    await contract.connect(grandma).setGrandchildren([kid1.address], [tomorrow]);

    await time.increaseTo(tomorrow + 10000); 

    await expect(contract.connect(kid1).withdraw()).to.be.fulfilled;
  });

  it("Повторне зняття -> транзакцію відхилено", async function () {
    const { contract, grandma, kid1, tomorrow } = await loadFixture(deployFixture);
    await contract.connect(grandma).setGrandchildren([kid1.address], [tomorrow]);

    await time.increaseTo(tomorrow);
    await contract.connect(kid1).withdraw();

    await expect(contract.connect(kid1).withdraw()).to.be.revertedWith("You already took your gift");
  });

  it("Спроба стороннього виклику (не онук)", async function () {
    const { contract, grandma, kid1, tomorrow, stranger } = await loadFixture(deployFixture);
    await contract.connect(grandma).setGrandchildren([kid1.address], [tomorrow]);

    await time.increaseTo(tomorrow);
    await expect(contract.connect(stranger).withdraw()).to.be.revertedWith("Not a grandchild");
  });

  it("Подія при знятті: правильна адреса та сума", async function () {
    const { contract, grandma, kid1, tomorrow, depositAmount } = await loadFixture(deployFixture);
    await contract.connect(grandma).setGrandchildren([kid1.address], [tomorrow]);

    await time.increaseTo(tomorrow);
    await expect(contract.connect(kid1).withdraw())
      .to.emit(contract, "Withdrawal")
      .withArgs(kid1.address, depositAmount);
  });
});