-- Paras Roadlines schema (structure only), generated from the phpMyAdmin dump
-- 'parasroadslines_db (5).sql'. Data rows and AUTO_INCREMENT counters removed.
-- Do NOT edit: the legacy PHP app shares this schema. Add changes as new numbered migrations.

CREATE DATABASE IF NOT EXISTS `parasroadslines_db`;
USE `parasroadslines_db`;

-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Generation Time: Oct 31, 2026 at 06:44 PM
-- Server version: 11.4.13-MariaDB
-- PHP Version: 8.2.33

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `parasroadslines_db`
--

-- --------------------------------------------------------

--
-- Table structure for table `add_attendance`
--

CREATE TABLE `add_attendance` (
  `id` int(10) NOT NULL,
  `emp_id` int(10) NOT NULL,
  `date` date NOT NULL,
  `status` varchar(5) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `add_customer`
--

CREATE TABLE `add_customer` (
  `id` int(10) NOT NULL,
  `cust_name` varchar(100) NOT NULL,
  `cust_phone` varchar(10) NOT NULL,
  `cust_phone1` varchar(10) NOT NULL,
  `email` varchar(40) NOT NULL,
  `cust_landmark` varchar(30) NOT NULL,
  `cust_city` varchar(30) NOT NULL,
  `cust_state` varchar(30) NOT NULL,
  `cust_pincode` varchar(10) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `add_cust_in_grp`
--

CREATE TABLE `add_cust_in_grp` (
  `id` int(11) NOT NULL,
  `date` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `parcel_id` int(11) NOT NULL,
  `grp_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `add_material`
--

CREATE TABLE `add_material` (
  `id` int(10) NOT NULL,
  `material_name` varchar(50) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `add_tripsheet`
--

CREATE TABLE `add_tripsheet` (
  `id` int(10) NOT NULL,
  `fk_vehicle_id` int(11) NOT NULL,
  `fk_parcel_id` int(11) NOT NULL,
  `status` varchar(15) NOT NULL,
  `assigned_date` date NOT NULL,
  `driverName` varchar(30) NOT NULL,
  `hamali1` varchar(30) NOT NULL,
  `hamali2` varchar(30) DEFAULT NULL,
  `diesel` varchar(10) NOT NULL,
  `toll` varchar(10) NOT NULL,
  `hamali_charge` varchar(10) NOT NULL,
  `deliverystatus` int(2) NOT NULL,
  `advance` varchar(10) NOT NULL,
  `reason` varchar(40) NOT NULL,
  `cDate` date NOT NULL,
  `url` varchar(200) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `add_vehical`
--

CREATE TABLE `add_vehical` (
  `vehical_id` int(11) NOT NULL,
  `vehicle_no` varchar(20) NOT NULL,
  `chesis_no` varchar(100) NOT NULL,
  `owner_name` varchar(50) NOT NULL,
  `type_of_vehical` varchar(20) NOT NULL,
  `brand` varchar(50) NOT NULL,
  `mobile` varchar(12) NOT NULL,
  `capacity` varchar(10) NOT NULL,
  `rc_book` varchar(300) NOT NULL,
  `license` varchar(300) NOT NULL,
  `insurance` varchar(300) NOT NULL,
  `upload_puc` varchar(300) NOT NULL,
  `register_date` date NOT NULL,
  `available_status` varchar(5) NOT NULL,
  `rc_ex` date NOT NULL,
  `license_ex` date NOT NULL,
  `insurance_ex` date NOT NULL,
  `puc_ex` date NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `admin`
--

CREATE TABLE `admin` (
  `id` int(11) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password` varchar(10) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `advance_salry`
--

CREATE TABLE `advance_salry` (
  `id` int(11) NOT NULL,
  `fk_emp_id` int(11) NOT NULL,
  `amount` varchar(6) NOT NULL,
  `purpose` varchar(150) NOT NULL,
  `date` date NOT NULL,
  `status` varchar(10) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `city`
--

CREATE TABLE `city` (
  `id` int(10) NOT NULL,
  `city_name` varchar(30) NOT NULL,
  `is_active` tinyint(4) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `create_group`
--

CREATE TABLE `create_group` (
  `id` int(11) NOT NULL,
  `grp_name` varchar(150) NOT NULL,
  `description` varchar(300) NOT NULL,
  `date` date NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `department`
--

CREATE TABLE `department` (
  `dept_id` int(20) NOT NULL,
  `dept_name` varchar(50) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `employee`
--

CREATE TABLE `employee` (
  `emp_id` int(10) NOT NULL,
  `fname` varchar(20) NOT NULL,
  `lname` varchar(30) NOT NULL,
  `address` varchar(50) NOT NULL,
  `email` varchar(300) NOT NULL,
  `dob` date NOT NULL,
  `contact_number` varchar(12) NOT NULL,
  `join_date` date NOT NULL,
  `monthly_salary` varchar(20) NOT NULL,
  `dept_id` int(20) NOT NULL,
  `position_id` int(11) NOT NULL,
  `pan` varchar(300) NOT NULL,
  `licence` varchar(300) NOT NULL,
  `username` varchar(30) NOT NULL,
  `password` varchar(30) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `otp`
--

CREATE TABLE `otp` (
  `id` int(10) NOT NULL,
  `otp` int(4) NOT NULL,
  `flag` int(2) NOT NULL,
  `vid` int(4) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `parcel`
--

CREATE TABLE `parcel` (
  `parcel_id` int(10) NOT NULL,
  `from_place_name` varchar(30) NOT NULL,
  `from_full_name` varchar(50) NOT NULL,
  `from_phone` varchar(12) NOT NULL,
  `from_phone1` varchar(12) NOT NULL,
  `from_address` varchar(100) NOT NULL,
  `to_place_name` varchar(30) NOT NULL,
  `to_full_name` varchar(30) NOT NULL,
  `to_phone` varchar(12) NOT NULL,
  `to_phone1` varchar(12) NOT NULL,
  `to_address` varchar(100) NOT NULL,
  `parcel_date` date NOT NULL,
  `material` varchar(20) NOT NULL,
  `no_of_package` varchar(10) NOT NULL,
  `description` varchar(100) NOT NULL,
  `weight` varchar(5) NOT NULL,
  `freight_charges` varchar(5) NOT NULL,
  `hamali` varchar(5) NOT NULL,
  `stationary` varchar(5) NOT NULL,
  `unloading` varchar(5) NOT NULL,
  `cross_amount` varchar(10) NOT NULL,
  `other_charges` varchar(10) NOT NULL,
  `total_amount` varchar(10) NOT NULL,
  `amt_pending` varchar(10) NOT NULL,
  `amt_paid` varchar(10) NOT NULL,
  `status_of_amount` varchar(10) NOT NULL,
  `parcel_status` varchar(3) NOT NULL,
  `invoice` varchar(10) NOT NULL,
  `isLoaded` int(2) NOT NULL,
  `isPaid` int(1) NOT NULL,
  `balance` varchar(10) NOT NULL,
  `mode` varchar(20) DEFAULT NULL,
  `CompletionDate` date NOT NULL,
  `isOnline` tinyint(1) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `position`
--

CREATE TABLE `position` (
  `position_id` int(11) NOT NULL,
  `position_name` varchar(50) NOT NULL,
  `per_day_salary` varchar(10) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `salary_details`
--

CREATE TABLE `salary_details` (
  `id` int(11) NOT NULL,
  `fk_emp_id` int(11) NOT NULL,
  `from_date` date NOT NULL,
  `to_date` date NOT NULL,
  `total_salary` varchar(10) NOT NULL,
  `given_date` date NOT NULL,
  `status` varchar(10) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sal_advance`
--

CREATE TABLE `sal_advance` (
  `id` int(10) NOT NULL,
  `emp_id` int(10) NOT NULL,
  `credit` int(10) NOT NULL,
  `debit` int(10) NOT NULL,
  `date` varchar(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `sent_sms`
--

CREATE TABLE `sent_sms` (
  `id` int(11) NOT NULL,
  `from_phone` varchar(12) NOT NULL,
  `to_phone` varchar(12) NOT NULL,
  `grp_id` int(11) DEFAULT NULL,
  `parcel_id` int(11) DEFAULT NULL,
  `sms` varchar(300) NOT NULL,
  `date` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `type` varchar(10) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci;

-- --------------------------------------------------------

--
-- Table structure for table `vehiclelogin`
--

CREATE TABLE `vehiclelogin` (
  `id` int(5) NOT NULL,
  `username` varchar(40) NOT NULL,
  `password` varchar(50) NOT NULL,
  `vid` int(5) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `vehicles`
--

CREATE TABLE `vehicles` (
  `id` int(10) NOT NULL,
  `vehical` varchar(20) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `add_attendance`
--
ALTER TABLE `add_attendance`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_emp` (`emp_id`);

--
-- Indexes for table `add_customer`
--
ALTER TABLE `add_customer`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `add_cust_in_grp`
--
ALTER TABLE `add_cust_in_grp`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_parcel_id2` (`parcel_id`),
  ADD KEY `fk_grp_id` (`grp_id`);

--
-- Indexes for table `add_material`
--
ALTER TABLE `add_material`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `add_tripsheet`
--
ALTER TABLE `add_tripsheet`
  ADD PRIMARY KEY (`id`) USING BTREE,
  ADD UNIQUE KEY `unique_trip` (`fk_vehicle_id`,`fk_parcel_id`,`assigned_date`);

--
-- Indexes for table `add_vehical`
--
ALTER TABLE `add_vehical`
  ADD PRIMARY KEY (`vehical_id`),
  ADD UNIQUE KEY `chesis_no` (`chesis_no`);

--
-- Indexes for table `admin`
--
ALTER TABLE `admin`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `advance_salry`
--
ALTER TABLE `advance_salry`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_emp_id` (`fk_emp_id`);

--
-- Indexes for table `city`
--
ALTER TABLE `city`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `create_group`
--
ALTER TABLE `create_group`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `department`
--
ALTER TABLE `department`
  ADD PRIMARY KEY (`dept_id`);

--
-- Indexes for table `employee`
--
ALTER TABLE `employee`
  ADD PRIMARY KEY (`emp_id`),
  ADD KEY `fk_dept` (`dept_id`),
  ADD KEY `fk_position_id` (`position_id`);

--
-- Indexes for table `otp`
--
ALTER TABLE `otp`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `parcel`
--
ALTER TABLE `parcel`
  ADD PRIMARY KEY (`parcel_id`),
  ADD KEY `parcel_id` (`parcel_id`),
  ADD KEY `parcel_date` (`parcel_date`),
  ADD KEY `status_of_amount` (`status_of_amount`),
  ADD KEY `amt_paid` (`amt_paid`);

--
-- Indexes for table `position`
--
ALTER TABLE `position`
  ADD PRIMARY KEY (`position_id`);

--
-- Indexes for table `salary_details`
--
ALTER TABLE `salary_details`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk3_emp_id` (`fk_emp_id`);

--
-- Indexes for table `sent_sms`
--
ALTER TABLE `sent_sms`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_grp_id_g` (`grp_id`),
  ADD KEY `fk_parcel_id_g` (`parcel_id`);

--
-- Indexes for table `vehiclelogin`
--
ALTER TABLE `vehiclelogin`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `vehicles`
--
ALTER TABLE `vehicles`
  ADD PRIMARY KEY (`id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `add_attendance`
--
ALTER TABLE `add_attendance`
  MODIFY `id` int(10) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `add_customer`
--
ALTER TABLE `add_customer`
  MODIFY `id` int(10) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `add_cust_in_grp`
--
ALTER TABLE `add_cust_in_grp`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `add_material`
--
ALTER TABLE `add_material`
  MODIFY `id` int(10) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `add_tripsheet`
--
ALTER TABLE `add_tripsheet`
  MODIFY `id` int(10) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `add_vehical`
--
ALTER TABLE `add_vehical`
  MODIFY `vehical_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `admin`
--
ALTER TABLE `admin`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `advance_salry`
--
ALTER TABLE `advance_salry`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `city`
--
ALTER TABLE `city`
  MODIFY `id` int(10) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `create_group`
--
ALTER TABLE `create_group`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `department`
--
ALTER TABLE `department`
  MODIFY `dept_id` int(20) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `employee`
--
ALTER TABLE `employee`
  MODIFY `emp_id` int(10) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `otp`
--
ALTER TABLE `otp`
  MODIFY `id` int(10) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `parcel`
--
ALTER TABLE `parcel`
  MODIFY `parcel_id` int(10) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `position`
--
ALTER TABLE `position`
  MODIFY `position_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `salary_details`
--
ALTER TABLE `salary_details`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `sent_sms`
--
ALTER TABLE `sent_sms`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `vehiclelogin`
--
ALTER TABLE `vehiclelogin`
  MODIFY `id` int(5) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `vehicles`
--
ALTER TABLE `vehicles`
  MODIFY `id` int(10) NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `add_attendance`
--
ALTER TABLE `add_attendance`
  ADD CONSTRAINT `fk_emp` FOREIGN KEY (`emp_id`) REFERENCES `employee` (`emp_id`);

--
-- Constraints for table `add_cust_in_grp`
--
ALTER TABLE `add_cust_in_grp`
  ADD CONSTRAINT `fk_grp_id` FOREIGN KEY (`grp_id`) REFERENCES `create_group` (`id`),
  ADD CONSTRAINT `fk_parcel_id2` FOREIGN KEY (`parcel_id`) REFERENCES `parcel` (`parcel_id`);

--
-- Constraints for table `advance_salry`
--
ALTER TABLE `advance_salry`
  ADD CONSTRAINT `fk_emp_id` FOREIGN KEY (`fk_emp_id`) REFERENCES `employee` (`emp_id`);

--
-- Constraints for table `employee`
--
ALTER TABLE `employee`
  ADD CONSTRAINT `fk_dept` FOREIGN KEY (`dept_id`) REFERENCES `department` (`dept_id`),
  ADD CONSTRAINT `fk_position_id` FOREIGN KEY (`position_id`) REFERENCES `position` (`position_id`);

--
-- Constraints for table `salary_details`
--
ALTER TABLE `salary_details`
  ADD CONSTRAINT `fk3_emp_id` FOREIGN KEY (`fk_emp_id`) REFERENCES `employee` (`emp_id`);

--
-- Constraints for table `sent_sms`
--
ALTER TABLE `sent_sms`
  ADD CONSTRAINT `fk_grp_id_g` FOREIGN KEY (`grp_id`) REFERENCES `create_group` (`id`),
  ADD CONSTRAINT `fk_parcel_id_g` FOREIGN KEY (`parcel_id`) REFERENCES `parcel` (`parcel_id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
