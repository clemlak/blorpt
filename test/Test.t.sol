// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.13;

import {Test, console} from "forge-std/Test.sol";
import {Deploy} from "./Deploy.sol";

interface Foo {
    function read() external returns (uint256);
}

contract GeneralTest is Test, Deploy {
    address public foo = address(0x123);

    function test_return() public {
        vm.etch(foo, hex"602a60005260206000f3");
        (bool success, bytes memory data) = foo.call(new bytes(0));
        assertEq(success, true);
        console.logBytes(data);
        uint256 value = abi.decode(data, (uint256));
        assertEq(value, 42);
    }

    function test_store_and_return() public {
        address target = deploy(hex"602a600055600b6011600039600b6000f360005460005260206000f3");
        (bool success, bytes memory data) = target.call(new bytes(0));
        assertEq(success, true);
        console.logBytes(data);
        uint256 value = abi.decode(data, (uint256));
        assertEq(value, 42);
        bytes32 storedValue = vm.load(target, bytes32(uint256(0)));
        assertEq(uint256(storedValue), 42);
    }

    function test_internal_function() public {
        address target =
            deploy(hex"6023600c60003960236000f33660041060165760003560e01c6357de26a4146018575b005b602a60005260206000f3");
        (bool success, bytes memory data) = target.call(new bytes(0));
        assertEq(success, true);
        console.logBytes(data);
        uint256 value = abi.decode(data, (uint256));
        assertEq(value, 42);
        bytes32 storedValue = vm.load(target, bytes32(uint256(0)));
        assertEq(uint256(storedValue), 42);
    }

    function test_entry_function() public {
        address target = deploy(hex"602a600055600f6011600039600f6000f36003565b60005460005260206000f3");
        uint256 value = Foo(target).read();
        assertEq(value, 42);
        bytes32 storedValue = vm.load(target, bytes32(uint256(0)));
        assertEq(uint256(storedValue), 42);
    }
}
