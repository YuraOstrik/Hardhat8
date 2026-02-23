// SPDX-License-Identifier: MIT

pragma solidity >=0.8.2 < 0.9.0;

contract GrandmaGift {
    address public grandma;
    uint256 public amountPerGrandchild;
    
    struct Grandchild {
        uint256 birthday;
        bool hasWithdrawn;
        bool isRegistered;
    }

    mapping(address => Grandchild) public grandchildren;
    address[] public grandchildrenList;

    event Withdrawal(address indexed grandchild, uint256 amount);

    constructor() payable {
        require(msg.value > 0, "Grandma must deposit some ETH");
        grandma = msg.sender;
    }

    function setGrandchildren(address[] calldata _addresses, uint256[] calldata _birthdays) external {
        require(msg.sender == grandma, "Only grandma can do this");
        require(_addresses.length == _birthdays.length, "Arrays length mismatch");
        require(grandchildrenList.length == 0, "Grandchildren already set");

        uint256 count = _addresses.length;
        amountPerGrandchild = address(this).balance / count;

        for (uint256 i = 0; i < count; i++) {
            grandchildren[_addresses[i]] = Grandchild(_birthdays[i], false, true);
            grandchildrenList.push(_addresses[i]);
        }
    }

    function withdraw() external {
        Grandchild storage kid = grandchildren[msg.sender];
        
        require(kid.isRegistered, "Not a grandchild");
        require(block.timestamp >= kid.birthday, "Too early! Wait for your birthday");
        require(!kid.hasWithdrawn, "You already took your gift");

        kid.hasWithdrawn = true;
        
        (bool success, ) = msg.sender.call{value: amountPerGrandchild}("");
        require(success, "Transfer failed");

        emit Withdrawal(msg.sender, amountPerGrandchild);
    }

    function get_current_balance() external view returns (uint256) {
        return address(this).balance;
    }
}

contract PaymentContract {
    
    event NewPayment(address indexed from, uint value);

    struct Payment{
        uint value;
        uint timestamp;
        address from;
        string message;
    }

    struct Transaction{
        uint total_payments;
        mapping(uint => Payment) payments;
    }

    mapping(address => Transaction) transactions;

    function get_current_balance() external view returns(uint){
        return address(this).balance;
    }

    function get_payment(address from, uint index) external view returns(Payment memory){
        return transactions[from].payments[index];
    }

    modifier min_payment(uint min) {
        require(msg.value >= min, "Transfered less than minimum");
        _;
    }

    function pay(string memory message) min_payment(2000) external payable{
        uint payment_number = transactions[msg.sender].total_payments;

        transactions[msg.sender].total_payments++;

        Payment memory new_payment = Payment(
            msg.value,
            block.timestamp,
            msg.sender,
            message
        );

        transactions[msg.sender].payments[payment_number] = new_payment;
        emit NewPayment(msg.sender, msg.value);
    }
}